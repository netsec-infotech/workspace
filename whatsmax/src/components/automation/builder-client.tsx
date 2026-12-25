"use client"

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useTheme } from "next-themes"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import {
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  Background,
  Controls,
  MiniMap,
  Panel,
  Handle,
  Position,
  MarkerType,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BarChart2,
  CheckCircle2,
  FlaskConical,
  GripVertical,
  Loader2,
  MinusCircle,
  Pause,
  Play,
  Save,
  Settings,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react"
import {
  WebhookTriggerSection,
  EMPTY_WEBHOOK_CONFIG,
  type WebhookTriggerConfig,
} from "./webhook-trigger-section"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  CATEGORY_LABEL_KEYS,
  CATEGORY_ORDER,
  COMMERCE_TRIGGERS,
  NODE_DEFS,
  STATUS_BADGE,
  TRIGGER_DEFS,
  TRIGGER_DEF_MAP,
  nodeDef,
  resolveNodeType,
  summarizeConfig,
  type NodeDef,
} from "./node-defs"
import {
  NodeFields,
  ResourcesProvider,
  type BuilderResources,
} from "./node-fields"
import { normalizeTriggerType } from "@/modules/automation/trigger-types"

/**
 * Automation flow builder — the Next.js port of resources/js/Pages/Automation/Builder.jsx.
 *
 * A react-flow canvas: drag nodes in from the categorised palette, wire them
 * together (condition nodes fan out into true/false handles), configure each one
 * in the right-hand panel, dry-run the graph, or generate the whole flow with AI.
 *
 * Persisted shape stays the engine's: nodes `{id, type, position, config}` and
 * edges `{id, from, to, branch}` — see modules/automation/services/engine.ts.
 */

/* ─── Types ──────────────────────────────────────────────────── */

export interface FlowNode {
  id: string
  type: string
  position?: { x: number; y: number }
  config?: Record<string, unknown>
  /** Legacy/AI shape — read as a fallback for `config`. */
  data?: Record<string, unknown>
}

export interface FlowEdge {
  id?: string
  from?: string
  to?: string
  branch?: string | null
  /** Legacy/AI shape. */
  source?: string
  target?: string
  sourceHandle?: string | null
}

export interface BuilderAutomation {
  uuid: string
  name: string
  status: string
  trigger_type: string | null
  trigger_config: Record<string, unknown>
  trigger_token: string | null
  nodes: FlowNode[]
  edges: FlowEdge[]
}

interface TestStep {
  node_id: string
  node_type: string
  label: string | null
  result: string
  message: string
  output?: Record<string, unknown> | null
  branch: string | null
}

interface TestRunResult {
  ok: boolean
  error?: string
  steps: TestStep[]
  contact?: { name: string; email: string | null; phone: string | null }
}

interface GeneratedWorkflow {
  name: string
  trigger_type: string
  trigger_config: Record<string, unknown>
  nodes: FlowNode[]
  edges: FlowEdge[]
}

type NodeData = {
  nodeType: string
  config: Record<string, unknown>
  triggerType?: string | null
}

type CanvasNode = Node<NodeData>

const TRIGGER_NODE_ID = "trigger-1"

const RESULT_META: Record<string, { Icon: typeof CheckCircle2; className: string }> = {
  ok: { Icon: CheckCircle2, className: "text-green-700 dark:text-green-400" },
  skipped: { Icon: MinusCircle, className: "text-muted-foreground" },
  error: { Icon: AlertCircle, className: "text-red-700 dark:text-red-400" },
}

/** Example prompts (Laravel: automation.ai_example_*), resolved with t() at render time. */
const AI_EXAMPLE_KEYS = [
  "automation.ai_example_welcome",
  "automation.ai_example_abandoned",
  "automation.ai_example_faq",
]

/* ─── Serialisation ──────────────────────────────────────────── */

const BRANCH_COLOR = { true: "#10b981", false: "#ef4444", default: "#6366f1" }

/* Shared canvas metrics — every node (trigger or action) is laid out on the
 * same column, row pitch and grid so the graph never drifts out of alignment. */
const NODE_WIDTH = 260
const NODE_COLUMN_X = 260
const NODE_ROW_GAP = 120
const NODE_FIRST_Y = 40
const GRID = 20

/** Row `n` of the default column (row 0 is the trigger). */
function defaultNodePosition(row: number) {
  return { x: NODE_COLUMN_X, y: NODE_FIRST_Y + row * NODE_ROW_GAP }
}

function snapToGrid(position: { x: number; y: number }) {
  return {
    x: Math.round(position.x / GRID) * GRID,
    y: Math.round(position.y / GRID) * GRID,
  }
}

function handleStyle(color: string, extra?: React.CSSProperties): React.CSSProperties {
  return { width: 9, height: 9, background: "var(--card)", border: `2px solid ${color}`, ...extra }
}

function edgeColor(handle?: string | null): string {
  if (handle === "false" || handle === "no") return BRANCH_COLOR.false
  if (handle === "true" || handle === "yes") return BRANCH_COLOR.true
  return BRANCH_COLOR.default
}

function styleEdge(edge: Edge): Edge {
  const color = edgeColor(edge.sourceHandle)
  return {
    ...edge,
    animated: true,
    style: { stroke: color, strokeWidth: 2 },
    markerEnd: { type: MarkerType.ArrowClosed, color },
  }
}

/** Normalise a stored branch label (the old linear builder wrote yes/no). */
function normaliseBranch(branch?: string | null): string | null {
  if (branch == null || branch === "") return null
  if (branch === "yes") return "true"
  if (branch === "no") return "false"
  return branch
}

function toCanvasNodes(raw: FlowNode[], triggerType: string): CanvasNode[] {
  const out: CanvasNode[] = []
  let seq = 0
  for (const n of raw ?? []) {
    const config = (n.config ?? n.data ?? {}) as Record<string, unknown>
    // Laravel-builder nodes keep the step type in data.nodeType (`type` is the
    // React Flow renderer name); port nodes keep it in `type`.
    const dataType = (n.data as Record<string, unknown> | undefined)?.nodeType
    const type = resolveNodeType(
      String((typeof dataType === "string" && dataType) || n.type || (config.nodeType as string) || "")
    )
    const isTrigger = type === "trigger" || type === "triggerNode"
    // Trigger always heads the column; actions keep the rows below it.
    const position = n.position ?? defaultNodePosition(isTrigger ? 0 : seq + 1)
    if (!isTrigger) seq += 1
    if (isTrigger) {
      out.push({
        id: String(n.id ?? TRIGGER_NODE_ID),
        type: "triggerNode",
        position,
        deletable: false,
        data: { nodeType: "trigger", config, triggerType },
      })
      continue
    }
    out.push({
      id: String(n.id),
      type: "automationNode",
      position,
      data: { nodeType: type, config },
    })
  }
  return out
}

/** Guarantee exactly one non-deletable trigger node, synced to trigger_type. */
function withTriggerNode(nodes: CanvasNode[], triggerType: string): CanvasNode[] {
  if (!nodes.some((n) => n.type === "triggerNode")) {
    return [
      {
        id: TRIGGER_NODE_ID,
        type: "triggerNode",
        position: defaultNodePosition(0),
        deletable: false,
        data: { nodeType: "trigger", config: {}, triggerType },
      },
      ...nodes,
    ]
  }
  return nodes.map((n) =>
    n.type === "triggerNode"
      ? { ...n, deletable: false, data: { ...n.data, triggerType } }
      : n
  )
}

function toCanvasEdges(raw: FlowEdge[], nodes: CanvasNode[]): Edge[] {
  // The old linear builder wrote a "no" edge to a phantom `__end__` target;
  // react-flow errors on edges whose endpoints do not exist, so drop them.
  const ids = new Set(nodes.map((n) => n.id))
  return (raw ?? [])
    .map((e, i) => {
      const source = String(e.from ?? e.source ?? "")
      const target = String(e.to ?? e.target ?? "")
      if (!ids.has(source) || !ids.has(target)) return null
      const handle = normaliseBranch(e.branch ?? e.sourceHandle)
      return styleEdge({
        id: String(e.id ?? `e-${source}-${target}-${handle ?? "x"}-${i}`),
        source,
        target,
        sourceHandle: handle,
      })
    })
    .filter((e): e is Edge => e !== null)
}

/** Canvas → persisted shape (what automationUpdateSchema validates). */
function serializeNodes(nodes: CanvasNode[]): FlowNode[] {
  return nodes.map((n) => ({
    id: n.id,
    type: n.type === "triggerNode" ? "trigger" : n.data.nodeType,
    position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
    config: n.data.config ?? {},
  }))
}

function serializeEdges(edges: Edge[]): FlowEdge[] {
  return edges.map((e) => ({
    id: e.id,
    from: e.source,
    to: e.target,
    branch: normaliseBranch(e.sourceHandle),
  }))
}

let nodeSeq = 0
function newNodeId(type: string) {
  nodeSeq += 1
  return `${type}-${Date.now().toString(36)}-${nodeSeq}`
}

/* ─── Canvas nodes ───────────────────────────────────────────── */

/** Lets the custom node bodies reach the builder's handlers across the react-flow boundary. */
const NodeActions = createContext<{
  onConfigure: (id: string) => void
  onDelete: (id: string) => void
}>({ onConfigure: () => {}, onDelete: () => {} })

function NodeIcon({ type, className = "h-4 w-4" }: { type: string; className?: string }) {
  const def = nodeDef(type)
  const Icon = def?.icon ?? Settings
  return <Icon className={className} />
}

/**
 * Every canvas node renders through this shell so width, padding, icon size,
 * type scale and the action column stay identical between trigger and actions.
 */
function NodeShell({
  accent,
  selected,
  icon,
  iconClassName,
  iconStyle,
  title,
  titleClassName = "",
  subtitle,
  subtitleClassName = "",
  actions,
  children,
}: {
  accent: string
  selected: boolean
  icon: ReactNode
  iconClassName?: string
  iconStyle?: React.CSSProperties
  title: ReactNode
  titleClassName?: string
  subtitle: ReactNode
  subtitleClassName?: string
  actions: ReactNode
  children?: ReactNode
}) {
  return (
    <div
      className="bg-card overflow-hidden rounded-xl border transition"
      style={{
        width: NODE_WIDTH,
        borderColor: selected ? accent : undefined,
        boxShadow: selected ? `0 0 0 3px ${accent}33` : undefined,
      }}
    >
      <div className="flex items-center gap-2.5 px-2.5 py-2">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconClassName ?? ""}`}
          style={iconStyle}
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className={`truncate text-xs font-semibold ${titleClassName}`}>{title}</div>
          <div className={`text-muted-foreground truncate text-[10px] leading-tight ${subtitleClassName}`}>
            {subtitle}
          </div>
        </div>
        {/* Fixed action column: nodes with one button line up with nodes with two. */}
        <div className="nodrag flex w-[52px] shrink-0 items-center justify-end">{actions}</div>
      </div>
      {children}
    </div>
  )
}

function NodeActionButton({
  title,
  onClick,
  className = "",
  children,
}: {
  title: string
  onClick?: (e: React.MouseEvent) => void
  className?: string
  children: ReactNode
}) {
  const shared = "flex h-6 w-6 items-center justify-center rounded transition"
  if (!onClick) {
    return (
      <span title={title} className={`text-muted-foreground ${shared} ${className}`}>
        {children}
      </span>
    )
  }
  return (
    <button type="button" title={title} className={`text-muted-foreground ${shared} ${className}`} onClick={onClick}>
      {children}
    </button>
  )
}

function AutomationNode({ id, data, selected }: NodeProps<CanvasNode>) {
  const { t } = useTranslation()
  const { onConfigure, onDelete } = useContext(NodeActions)
  const def = nodeDef(data.nodeType)
  const color = def?.color ?? "#6b7280"
  const label = String(data.config?.label ?? "")
  const summary = label !== "" ? label : summarizeConfig(data.nodeType, data.config ?? {}, t)
  const isCondition = def?.branching === true

  return (
    <NodeShell
      accent={color}
      selected={selected}
      icon={<NodeIcon type={data.nodeType} className="h-3.5 w-3.5" />}
      iconStyle={{ background: `${color}1f`, color }}
      title={def ? t(def.labelKey) : data.nodeType}
      subtitle={summary || t("automation.click_to_configure")}
      subtitleClassName={summary ? "" : "italic"}
      actions={
        <>
          <NodeActionButton
            title={t("common.settings")}
            className="hover:bg-muted hover:text-foreground"
            onClick={(e) => {
              e.stopPropagation()
              onConfigure(id)
            }}
          >
            <Settings className="h-3.5 w-3.5" />
          </NodeActionButton>
          <NodeActionButton
            title={t("common.delete")}
            className="hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-900/30 dark:hover:text-red-400"
            onClick={(e) => {
              e.stopPropagation()
              onDelete(id)
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </NodeActionButton>
        </>
      }
    >
      <Handle type="target" position={Position.Top} style={handleStyle(color)} />

      {isCondition ? (
        <>
          <div className="flex justify-between px-3 pb-1.5 text-[9px] font-bold">
            <span className="text-green-700 dark:text-green-400">✓ {t("common.yes")}</span>
            <span className="text-red-700 dark:text-red-400">✗ {t("common.no")}</span>
          </div>
          <Handle
            type="source"
            id="true"
            position={Position.Bottom}
            style={handleStyle(BRANCH_COLOR.true, { left: "30%" })}
          />
          <Handle
            type="source"
            id="false"
            position={Position.Bottom}
            style={handleStyle(BRANCH_COLOR.false, { left: "70%" })}
          />
        </>
      ) : (
        <Handle type="source" position={Position.Bottom} style={handleStyle(color)} />
      )}
    </NodeShell>
  )
}

function TriggerNode({ id, data, selected }: NodeProps<CanvasNode>) {
  const { t } = useTranslation()
  const { onConfigure } = useContext(NodeActions)
  const accent = "#6366f1"
  const trigger = data.triggerType ? TRIGGER_DEF_MAP[data.triggerType] : undefined
  const TriggerIcon = trigger?.icon
  return (
    <NodeShell
      accent={accent}
      selected={selected}
      icon={<Zap className="h-3.5 w-3.5" />}
      iconClassName="bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400"
      title={
        <span className="flex items-center gap-1.5">
          {TriggerIcon && <TriggerIcon className="h-3 w-3 shrink-0" style={{ color: accent }} />}
          <span className={`truncate ${trigger ? "" : "text-muted-foreground italic"}`}>
            {trigger ? t(trigger.labelKey) : t("automation.select_trigger")}
          </span>
        </span>
      }
      subtitle={t("automation.trigger")}
      subtitleClassName="font-semibold uppercase tracking-wider"
      actions={
        <NodeActionButton
          title={t("common.settings")}
          className="hover:bg-muted hover:text-foreground"
          onClick={(e) => {
            e.stopPropagation()
            onConfigure(id)
          }}
        >
          <Settings className="h-3.5 w-3.5" />
        </NodeActionButton>
      }
    >
      <Handle type="source" position={Position.Bottom} style={handleStyle(accent)} />
    </NodeShell>
  )
}


const nodeTypes = { automationNode: AutomationNode, triggerNode: TriggerNode }

/* ─── Config panels ──────────────────────────────────────────── */

function PanelShell({
  title,
  color,
  icon,
  onClose,
  children,
  footer,
}: {
  title: string
  color: string
  icon: React.ReactNode
  onClose: () => void
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <div className="bg-card absolute inset-y-0 right-0 z-10 flex w-[320px] max-w-full flex-col border-l shadow-2xl">
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ background: color }}
      >
        <div className="flex items-center gap-2 text-white">
          {icon}
          <span className="text-sm font-bold">{title}</span>
        </div>
        <button type="button" onClick={onClose} className="text-white/70 transition hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
      {footer && <div className="border-t p-3">{footer}</div>}
    </div>
  )
}

function TokenHint() {
  const { t } = useTranslation()
  return (
    <div className="bg-muted text-muted-foreground rounded-lg border px-2.5 py-2 text-[10.5px] leading-relaxed">
      <strong>{t("automation.available_tokens")}</strong> <code>{"{{contact.name}}"}</code>, <code>{"{{contact.email}}"}</code>,{" "}
      <code>{"{{contact.phone}}"}</code>, <code>{"{{message.body}}"}</code>,{" "}
      <code>{"{{context.key}}"}</code>
    </div>
  )
}

function NodeConfigPanel({
  node,
  onChange,
  onClose,
  onDelete,
}: {
  node: CanvasNode
  onChange: (id: string, config: Record<string, unknown>) => void
  onClose: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const def = nodeDef(node.data.nodeType)
  const config = node.data.config ?? {}
  const set = (key: string, value: unknown) => onChange(node.id, { ...config, [key]: value })

  return (
    <PanelShell
      title={def ? t(def.labelKey) : node.data.nodeType}
      color={def?.color ?? "#6366f1"}
      icon={<NodeIcon type={node.data.nodeType} className="h-4 w-4" />}
      onClose={onClose}
      footer={
        <Button
          variant="outline"
          className="w-full border-red-200 text-red-700 dark:text-red-400 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-900/20"
          onClick={onDelete}
        >
          <Trash2 className="mr-2 h-3.5 w-3.5" /> {t("automation.delete_node")}
        </Button>
      }
    >
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold">{t("automation.node_label_optional")}</Label>
        <Input
          value={String(config.label ?? "")}
          onChange={(e) => set("label", e.target.value)}
          placeholder={def ? t(def.labelKey) : ""}
        />
      </div>
      <NodeFields type={node.data.nodeType} d={config} set={set} />
      <TokenHint />
    </PanelShell>
  )
}

function TriggerConfigPanel({
  automationUuid,
  triggerType,
  triggerConfig,
  onTypeChange,
  onConfigChange,
  webhookUrl,
  webhookConfig,
  onWebhookConfigChange,
  onGenerateToken,
  generatingToken,
  hasToken,
  onClose,
}: {
  automationUuid: string
  triggerType: string
  triggerConfig: Record<string, unknown>
  onTypeChange: (v: string) => void
  onConfigChange: (patch: Record<string, unknown>) => void
  webhookUrl: string | null
  webhookConfig: WebhookTriggerConfig
  onWebhookConfigChange: (patch: Partial<WebhookTriggerConfig>) => void
  onGenerateToken: () => void
  generatingToken: boolean
  hasToken: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const orderTokens =
    triggerType === "cart_abandoned"
      ? ["{{context.cart_total}}", "{{context.recovery_url}}", "{{context.order_currency}}"]
      : [
          "{{context.order_number}}",
          "{{context.order_total}}",
          "{{context.order_currency}}",
          "{{context.tracking_url}}",
          "{{context.store_name}}",
        ]
  const selected = triggerType ? TRIGGER_DEF_MAP[triggerType] : undefined

  return (
    <PanelShell
      title={t("automation.trigger")}
      color="#1e293b"
      icon={<Zap className="h-4 w-4 text-amber-700 dark:text-amber-400" />}
      onClose={onClose}
    >
      <p className="text-muted-foreground text-[11px]">{t("automation.trigger_panel_intro")}</p>

      <div className="space-y-1.5">
        <Label className="text-xs font-semibold">{t("automation.trigger")}</Label>
        <Select value={triggerType} onValueChange={onTypeChange}>
          <SelectTrigger className="text-xs">
            <SelectValue placeholder={t("automation.select_trigger")} />
          </SelectTrigger>
          <SelectContent>
            {TRIGGER_DEFS.map((tr) => (
              <SelectItem key={tr.value} value={tr.value}>
                {t(tr.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selected && (
          <p className="text-muted-foreground text-[11px]">{t(selected.descriptionKey)}</p>
        )}
      </div>

      {(triggerType === "keyword" ||
        triggerType === "inbound_message" ||
        triggerType === "message_received") && (
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">{t("automation.keyword_filter_optional")}</Label>
          <p className="text-muted-foreground text-[11px]">{t("automation.keyword_filter_hint")}</p>
          <Input
            value={
              Array.isArray(triggerConfig.keywords)
                ? (triggerConfig.keywords as unknown[]).join(", ")
                : ""
            }
            onChange={(e) =>
              onConfigChange({
                keywords: e.target.value
                  .split(",")
                  .map((k) => k.trim())
                  .filter(Boolean),
              })
            }
            placeholder={t("automation.placeholder_keywords")}
          />
        </div>
      )}

      {triggerType === "tag_added" && (
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">{t("automation.trigger_tag_optional")}</Label>
          <Input
            value={String(triggerConfig.tag ?? "")}
            onChange={(e) => onConfigChange({ tag: e.target.value })}
            placeholder={t("automation.placeholder_tag_name")}
          />
          <p className="text-muted-foreground text-[11px]">{t("automation.trigger_tag_hint")}</p>
        </div>
      )}

      {triggerType === "webhook" && (
        <WebhookTriggerSection
          automationUuid={automationUuid}
          webhookUrl={webhookUrl}
          hasToken={hasToken}
          generatingToken={generatingToken}
          onGenerateToken={onGenerateToken}
          config={webhookConfig}
          onChange={onWebhookConfigChange}
        />
      )}

      {COMMERCE_TRIGGERS.includes(triggerType) && (
        <div className="bg-muted space-y-1.5 rounded-lg border p-2.5">
          <p className="text-[11px] font-bold">{t("automation.available_tokens_heading")}</p>
          <p className="text-muted-foreground text-[11px]">{t("automation.available_tokens_hint")}</p>
          <div className="flex flex-wrap gap-1">
            {orderTokens.map((tok) => (
              <code key={tok} className="bg-background rounded border px-1.5 py-0.5 text-[9.5px]">
                {tok}
              </code>
            ))}
          </div>
        </div>
      )}
    </PanelShell>
  )
}

/* ─── Modals ─────────────────────────────────────────────────── */

function TestResultModal({
  open,
  onOpenChange,
  loading,
  result,
  onRerun,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  loading: boolean
  result: TestRunResult | null
  onRerun: () => void
}) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-indigo-600 dark:text-indigo-300" />{" "}
            {t("automation.test_title")}
          </DialogTitle>
          <DialogDescription>{t("automation.test_subtitle")}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600 dark:text-indigo-300" />
              <span className="text-muted-foreground mt-2 text-xs">{t("automation.test_running")}</span>
            </div>
          ) : !result ? null : !result.ok ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-900/20 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{result.error || t("automation.test_failed")}</span>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-muted-foreground bg-muted flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-3 py-2 text-xs">
                <span>{t("automation.test_steps_count", { count: result.steps.length })}</span>
                {result.contact && (
                  <span className="opacity-70">
                    · {t("automation.test_sample_contact", { name: result.contact.name })}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {result.steps.map((s, i) => {
                  const meta = RESULT_META[s.result] ?? RESULT_META.ok
                  const def = nodeDef(s.node_type)
                  const MetaIcon = meta.Icon
                  return (
                    <div
                      key={`${s.node_id}-${i}`}
                      className="bg-card flex items-start gap-3 rounded-lg border p-3"
                    >
                      <span className="text-muted-foreground w-4 shrink-0 pt-0.5 text-center text-[10px] font-bold">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold">
                            {s.label || (def ? t(def.labelKey) : s.node_type)}
                          </span>
                          {s.branch && (
                            <Badge
                              className={
                                s.branch === "true"
                                  ? "border-transparent bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                                  : "border-transparent bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                              }
                            >
                              {s.branch === "true" ? t("common.yes") : t("common.no")}
                            </Badge>
                          )}
                        </div>
                        <div className="text-muted-foreground mt-0.5 break-words text-xs">
                          {s.message}
                        </div>
                      </div>
                      <MetaIcon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.className}`} />
                    </div>
                  )
                })}
              </div>
              <div className="text-muted-foreground flex items-start gap-1.5 text-[11px]">
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                {t("automation.test_disclaimer")}
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.close")}
          </Button>
          <Button onClick={onRerun} disabled={loading}>
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <FlaskConical className="mr-2 h-4 w-4" />
            )}
            {t("automation.test_run_again")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AiGenerateModal({
  open,
  onOpenChange,
  prompt,
  setPrompt,
  loading,
  error,
  onGenerate,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  prompt: string
  setPrompt: (v: string) => void
  loading: boolean
  error: string | null
  onGenerate: () => void
}) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-purple-600 dark:text-purple-400" />{" "}
            {t("automation.ai_title")}
          </DialogTitle>
          <DialogDescription>{t("automation.ai_subtitle")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Textarea
            autoFocus
            rows={5}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t("automation.ai_placeholder")}
            disabled={loading}
          />
          <div className="flex flex-wrap gap-1.5">
            {AI_EXAMPLE_KEYS.map((key) => {
              const ex = t(key)
              return (
                <button
                  key={key}
                  type="button"
                  disabled={loading}
                  onClick={() => setPrompt(ex)}
                  className="text-muted-foreground hover:bg-muted rounded-full border px-2.5 py-1 text-left text-[11px] transition disabled:opacity-50"
                >
                  {ex.length > 46 ? `${ex.slice(0, 46)}…` : ex}
                </button>
              )
            })}
          </div>
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-900/20 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </div>
          )}
          <div className="text-muted-foreground flex items-start gap-1.5 text-[11px]">
            <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
            {t("automation.ai_disclaimer")}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            {t("common.cancel")}
          </Button>
          <Button
            onClick={onGenerate}
            disabled={loading || prompt.trim().length < 3}
            className="bg-purple-600 text-white hover:bg-purple-700"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t("automation.ai_generating")}
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" /> {t("automation.ai_generate")}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ConfirmDeleteModal({
  target,
  onCancel,
  onConfirm,
}: {
  target: { nodes: Node[] } | null
  onCancel: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  const count = target?.nodes.length ?? 0
  const only = count === 1 ? (target?.nodes[0] as CanvasNode | undefined) : undefined
  const onlyDef = only ? nodeDef(String(only.data?.nodeType ?? "")) : undefined
  const name = only
    ? String(only.data?.config?.label ?? "") ||
      (onlyDef ? t(onlyDef.labelKey) : "") ||
      t("automation.this_node")
    : ""

  return (
    <Dialog open={target !== null} onOpenChange={(v) => !v && onCancel()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-red-700 dark:text-red-400" />{" "}
            {t("automation.delete_node_confirm_title")}
          </DialogTitle>
          <DialogDescription>
            {count > 1
              ? t("automation.delete_nodes_confirm_body", { count })
              : t("automation.delete_node_confirm_body", { name })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
          <Button className="bg-red-600 text-white hover:bg-red-700" onClick={onConfirm}>
            <Trash2 className="mr-2 h-4 w-4" /> {t("common.delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ─── Builder ────────────────────────────────────────────────── */

function BuilderInner({
  automation,
  appUrl,
}: {
  automation: BuilderAutomation
  appUrl: string
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const { resolvedTheme } = useTheme()
  const { screenToFlowPosition, deleteElements } = useReactFlow()

  const [name, setName] = useState(automation.name)
  const [status, setStatus] = useState(automation.status)
  const [triggerType, setTriggerType] = useState<string>(automation.trigger_type ?? "")
  const [triggerConfig, setTriggerConfig] = useState<Record<string, unknown>>(
    automation.trigger_config ?? {}
  )
  const [triggerToken, setTriggerToken] = useState<string | null>(automation.trigger_token)

  const initialNodes = withTriggerNode(
    toCanvasNodes(automation.nodes ?? [], automation.trigger_type ?? ""),
    automation.trigger_type ?? ""
  )
  const [nodes, setNodes, onNodesChange] = useNodesState<CanvasNode>(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    toCanvasEdges(automation.edges ?? [], initialNodes)
  )

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [saving, setSaving] = useState(false)
  const [togglingStatus, setTogglingStatus] = useState(false)
  const [generatingToken, setGeneratingToken] = useState(false)

  const [testOpen, setTestOpen] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<TestRunResult | null>(null)

  const [aiOpen, setAiOpen] = useState(false)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiPrompt, setAiPrompt] = useState("")

  const [confirmDelete, setConfirmDelete] = useState<{
    nodes: Node[]
    resolve: (ok: boolean) => void
  } | null>(null)

  const webhookUrl = triggerToken ? `${appUrl}/api/webhooks/automation/${triggerToken}` : null

  // The webhook block lives inside trigger_config, so it saves with everything
  // else. The server strips the signing secret out of what it sends back, so
  // what arrives here is always the `has_secret` shape.
  const webhookConfig: WebhookTriggerConfig = {
    ...EMPTY_WEBHOOK_CONFIG,
    ...((triggerConfig.webhook as Partial<WebhookTriggerConfig> | undefined) ?? {}),
  }
  const updateWebhookConfig = useCallback(
    (patch: Partial<WebhookTriggerConfig>) =>
      setTriggerConfig((c) => ({
        ...c,
        webhook: {
          ...EMPTY_WEBHOOK_CONFIG,
          ...((c.webhook as Partial<WebhookTriggerConfig> | undefined) ?? {}),
          ...patch,
        },
      })),
    []
  )
  const selectedNode = nodes.find((n) => n.id === selectedId) ?? null

  /* ── Graph editing ───────────────────────────────────────── */

  const addNode = useCallback(
    (type: string, position?: { x: number; y: number }) => {
      setNodes((nds) => [
        ...nds,
        {
          id: newNodeId(type),
          type: "automationNode",
          position: position ?? defaultNodePosition(nds.length),
          data: { nodeType: type, config: {} },
        },
      ])
    },
    [setNodes]
  )

  const updateNodeConfig = useCallback(
    (id: string, config: Record<string, unknown>) => {
      setNodes((nds) => nds.map((n) => (n.id === id ? { ...n, data: { ...n.data, config } } : n)))
    },
    [setNodes]
  )

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds).map(styleEdge)),
    [setEdges]
  )

  // Single confirmation gate for every delete path (node trash icon, panel
  // button, Delete key) — deleteElements and the keyboard both run through it.
  const onBeforeDelete = useCallback(
    ({ nodes: delNodes }: { nodes: Node[]; edges: Edge[] }) => {
      if (!delNodes || delNodes.length === 0) return Promise.resolve(true)
      return new Promise<boolean>((resolve) => setConfirmDelete({ nodes: delNodes, resolve }))
    },
    []
  )

  const resolveDelete = (ok: boolean) => {
    confirmDelete?.resolve(ok)
    if (ok) setSelectedId(null)
    setConfirmDelete(null)
  }

  const deleteNode = useCallback(
    (id: string) => {
      void deleteElements({ nodes: [{ id }] })
    },
    [deleteElements]
  )

  const onDragStart = (e: React.DragEvent, type: string) => {
    e.dataTransfer.setData("application/automation-node", type)
    e.dataTransfer.effectAllowed = "move"
  }

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
  }, [])

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      const type = e.dataTransfer.getData("application/automation-node")
      if (!type || !NODE_DEFS[type]) return
      // Centre the node on the cursor and snap it, so drops land on the same
      // grid as everything else instead of wherever the pointer happened to be.
      const point = screenToFlowPosition({ x: e.clientX, y: e.clientY })
      addNode(type, snapToGrid({ x: point.x - NODE_WIDTH / 2, y: point.y - 24 }))
    },
    [addNode, screenToFlowPosition]
  )

  const changeTriggerType = (value: string) => {
    setTriggerType(value)
    setNodes((nds) =>
      nds.map((n) =>
        n.type === "triggerNode" ? { ...n, data: { ...n.data, triggerType: value } } : n
      )
    )
  }

  /* ── Persist ─────────────────────────────────────────────── */

  async function save() {
    if (!name.trim()) {
      toast.error(t("automation.name_required"))
      return
    }
    setSaving(true)
    const res = await fetch(`/api/app/automations/${automation.uuid}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        trigger_type: triggerType || null,
        trigger_config: triggerConfig,
        nodes: serializeNodes(nodes),
        edges: serializeEdges(edges),
      }),
    })
    setSaving(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("automation.save_failed"))
      return
    }
    toast.success(t("automation.saved_toast"))
    router.refresh()
  }

  async function toggleStatus() {
    const next = status === "active" ? "paused" : "active"
    setTogglingStatus(true)
    const res = await fetch(`/api/app/automations/${automation.uuid}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    })
    setTogglingStatus(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("automation.status_update_failed"))
      return
    }
    setStatus(next)
    toast.success(next === "active" ? t("automation.activated_toast") : t("automation.paused_toast"))
  }

  async function generateToken() {
    setGeneratingToken(true)
    const res = await fetch(`/api/app/automations/${automation.uuid}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ generate_token: true }),
    })
    setGeneratingToken(false)
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("automation.token_failed"))
      return
    }
    const updated = await res.json()
    setTriggerToken(updated.trigger_token)
    toast.success(t("automation.token_generated_toast"))
  }

  /* ── Test / AI ───────────────────────────────────────────── */

  async function runTest() {
    setTestOpen(true)
    setTesting(true)
    setTestResult(null)
    try {
      const res = await fetch(`/api/app/automations/${automation.uuid}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodes: serializeNodes(nodes),
          edges: serializeEdges(edges),
          trigger_type: triggerType || null,
        }),
      })
      const body = await res.json().catch(() => ({}))
      setTestResult(
        res.ok
          ? (body as TestRunResult)
          : { ok: false, error: body?.message || t("automation.test_failed"), steps: [] }
      )
    } catch {
      setTestResult({ ok: false, error: t("automation.test_failed"), steps: [] })
    } finally {
      setTesting(false)
    }
  }

  function applyGraph(graph: GeneratedWorkflow) {
    const trigger = String(normalizeTriggerType(graph.trigger_type) ?? "")
    const next = withTriggerNode(toCanvasNodes(graph.nodes ?? [], trigger), trigger)
    setName(graph.name || name)
    setTriggerType(trigger)
    setTriggerConfig(graph.trigger_config ?? {})
    setNodes(next)
    setEdges(toCanvasEdges(graph.edges ?? [], next))
    setSelectedId(null)
  }

  async function generateAi() {
    const prompt = aiPrompt.trim()
    if (prompt.length < 3) {
      setAiError(t("automation.ai_prompt_required"))
      return
    }
    setAiLoading(true)
    setAiError(null)
    try {
      const res = await fetch(`/api/app/automations/${automation.uuid}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // persist:false — the graph is only dropped on the canvas for review;
        // the saved automation is untouched until the user hits Save.
        body: JSON.stringify({ prompt, persist: false }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setAiError(body?.message || t("automation.ai_failed"))
        return
      }
      applyGraph(body as GeneratedWorkflow)
      setAiOpen(false)
      setAiPrompt("")
      toast.success(t("automation.ai_generated_toast"))
    } catch {
      setAiError(t("automation.ai_failed"))
    } finally {
      setAiLoading(false)
    }
  }

  /* ── Palette ─────────────────────────────────────────────── */

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase()
    return CATEGORY_ORDER.map((cat) => ({
      cat,
      items: Object.values(NODE_DEFS).filter(
        (def: NodeDef) =>
          def.category === cat &&
          (q === "" || def.type.includes(q) || t(def.labelKey).toLowerCase().includes(q))
      ),
    })).filter((g) => g.items.length > 0)
  }, [search, t])

  const badge = STATUS_BADGE[status] ?? STATUS_BADGE.draft

  return (
    <NodeActions.Provider value={{ onConfigure: setSelectedId, onDelete: deleteNode }}>
      <div className="space-y-3">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/app/automations"
              className="text-muted-foreground hover:text-foreground transition"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 max-w-xs text-base font-semibold"
              placeholder={t("automation.automation_name_placeholder")}
            />
            <Badge className={badge.className}>{t(badge.labelKey)}</Badge>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href={`/app/automations/${automation.uuid}/runs`}>
              <BarChart2 className="mr-2 h-4 w-4" /> {t("automation.runs")}
            </Link>
          </Button>
        </div>

        {/* Canvas shell */}
        <div className="bg-card flex h-[calc(100vh-14rem)] min-h-[540px] overflow-hidden rounded-xl border">
          {/* Palette */}
          <aside className="bg-muted/40 flex w-[228px] shrink-0 flex-col overflow-y-auto border-r p-3">
            <div className="text-muted-foreground mb-1 text-[10px] font-bold uppercase tracking-wider">
              {t("automation.add_node")}
            </div>
            <div className="text-muted-foreground mb-2 flex items-center gap-1 text-[9.5px]">
              <GripVertical className="h-3 w-3" /> {t("automation.drag_node_hint")}
            </div>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("automation.search_nodes")}
              className="mb-3 h-8 text-xs"
            />
            {grouped.map(({ cat, items }) => (
              <div key={cat} className="mb-3">
                <div className="text-muted-foreground mb-1.5 text-[9px] font-bold uppercase tracking-widest">
                  {t(CATEGORY_LABEL_KEYS[cat])}
                </div>
                <div className="space-y-1">
                  {items.map((def) => {
                    const Icon = def.icon
                    return (
                      <button
                        key={def.type}
                        type="button"
                        draggable
                        onDragStart={(e) => onDragStart(e, def.type)}
                        onClick={() => addNode(def.type)}
                        title={t(def.descriptionKey)}
                        className="bg-card hover:bg-accent flex w-full cursor-grab items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 text-left text-[11px] shadow-sm transition"
                      >
                        <span className="shrink-0" style={{ color: def.color }}>
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate font-medium">{t(def.labelKey)}</span>
                        <GripVertical className="text-muted-foreground/40 ml-auto h-3 w-3 shrink-0" />
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
            {grouped.length === 0 && (
              <p className="text-muted-foreground text-xs">
                {t("automation.no_nodes_match", { query: search })}
              </p>
            )}
          </aside>

          {/* Flow */}
          <div className="relative min-w-0 flex-1" onDrop={onDrop} onDragOver={onDragOver}>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={(_, node) => setSelectedId(node.id)}
              onPaneClick={() => setSelectedId(null)}
              onBeforeDelete={onBeforeDelete}
              nodeTypes={nodeTypes}
              colorMode={resolvedTheme === "dark" ? "dark" : "light"}
              deleteKeyCode="Delete"
              snapToGrid
              snapGrid={[GRID, GRID]}
              fitView
              proOptions={{ hideAttribution: true }}
            >
              <Background gap={GRID} />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(n) => nodeDef(String((n.data as NodeData)?.nodeType ?? ""))?.color ?? "#6366f1"}
                className="!bg-muted rounded-lg border"
              />

              <Panel position="top-right">
                <div className="bg-card flex items-center gap-2 rounded-xl border p-2 shadow-lg">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setAiError(null)
                      setAiOpen(true)
                    }}
                    className="text-purple-600 dark:text-purple-400"
                  >
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" /> {t("automation.ai_generate_short")}
                  </Button>
                  <Button variant="outline" size="sm" onClick={runTest} disabled={testing}>
                    {testing ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FlaskConical className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {t("automation.test")}
                  </Button>
                  <Button variant="outline" size="sm" onClick={toggleStatus} disabled={togglingStatus}>
                    {togglingStatus ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : status === "active" ? (
                      <Pause className="mr-1.5 h-3.5 w-3.5" />
                    ) : (
                      <Play className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {status === "active" ? t("automation.pause") : t("automation.activate")}
                  </Button>
                  <Button size="sm" onClick={save} disabled={saving}>
                    {saving ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {saving ? t("automation.saving") : t("common.save")}
                  </Button>
                </div>
              </Panel>

              <Panel position="bottom-center">
                <div className="bg-card text-muted-foreground rounded-full border px-3 py-1 text-[10px] shadow-sm">
                  {t("automation.canvas_hint")}
                </div>
              </Panel>
            </ReactFlow>

            {/* Config panels */}
            {selectedNode && selectedNode.type === "automationNode" && (
              <NodeConfigPanel
                node={selectedNode}
                onChange={updateNodeConfig}
                onClose={() => setSelectedId(null)}
                onDelete={() => deleteNode(selectedNode.id)}
              />
            )}
            {selectedNode && selectedNode.type === "triggerNode" && (
              <TriggerConfigPanel
                automationUuid={automation.uuid}
                triggerType={triggerType}
                triggerConfig={triggerConfig}
                onTypeChange={changeTriggerType}
                onConfigChange={(patch) => setTriggerConfig((c) => ({ ...c, ...patch }))}
                webhookUrl={webhookUrl}
                webhookConfig={webhookConfig}
                onWebhookConfigChange={updateWebhookConfig}
                onGenerateToken={generateToken}
                generatingToken={generatingToken}
                hasToken={Boolean(triggerToken)}
                onClose={() => setSelectedId(null)}
              />
            )}
          </div>
        </div>

        <TestResultModal
          open={testOpen}
          onOpenChange={setTestOpen}
          loading={testing}
          result={testResult}
          onRerun={runTest}
        />
        <AiGenerateModal
          open={aiOpen}
          onOpenChange={(v) => {
            if (aiLoading) return
            setAiOpen(v)
          }}
          prompt={aiPrompt}
          setPrompt={setAiPrompt}
          loading={aiLoading}
          error={aiError}
          onGenerate={generateAi}
        />
        <ConfirmDeleteModal
          target={confirmDelete}
          onCancel={() => resolveDelete(false)}
          onConfirm={() => resolveDelete(true)}
        />
      </div>
    </NodeActions.Provider>
  )
}

export function BuilderClient({
  automation,
  appUrl,
  resources,
}: {
  automation: BuilderAutomation
  appUrl: string
  resources: BuilderResources
}) {
  return (
    <ResourcesProvider value={resources}>
      <ReactFlowProvider>
        <BuilderInner automation={automation} appUrl={appUrl} />
      </ReactFlowProvider>
    </ResourcesProvider>
  )
}
