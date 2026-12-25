export interface TaskStatusConfig {
  id: number;
  status_key: string;
  label: string;
  color: string;
  category: string;
  position: number;
  is_default: boolean;
  is_closed: boolean;
}

export interface TaskLabelConfig {
  id: number;
  name: string;
  color: string;
}

export interface TaskCustomField {
  id: number;
  field_key: string;
  label: string;
  field_type: 'text' | 'number' | 'date' | 'select' | 'boolean';
  options: string[];
  required: boolean;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskChecklistItemRecord {
  id: number;
  checklist_id: number;
  task_id: number;
  title: string;
  description?: string;
  assignee_id?: number | null;
  assignee_name?: string | null;
  due_date?: string | null;
  estimated_hours?: number;
  is_completed: boolean;
  completed_by_name?: string | null;
  sort_order?: number;
}

export interface TaskChecklistRecord {
  id: number;
  task_id: number;
  title: string;
  description?: string;
  sort_order?: number;
  items: TaskChecklistItemRecord[];
  total_items?: number;
  completed_items?: number;
  progress?: number;
}

export interface RecurrenceRule {
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly';
  interval: number;
  enabled: boolean;
}

export interface TaskReviewHistoryEntry {
  id: number;
  task_id: number;
  action: string;
  previous_status: string;
  new_status: string;
  actor_id?: number | null;
  actor_name: string;
  actor_role?: string;
  comment?: string;
  entry_type?: string;
  attachments?: any[];
  round_number?: number;
  created_at: string;
}

export interface TaskPermissions {
  can_edit_config: boolean;
  can_manage_structure: boolean;
  can_start: boolean;
  can_submit: boolean;
  can_resume: boolean;
  can_resubmit: boolean;
  can_approve: boolean;
  can_request_changes: boolean;
  can_reject?: boolean;
  can_reopen_rejected?: boolean;
  is_locked_for_employee: boolean;
  is_reviewer: boolean;
  is_assignee: boolean;
  is_admin: boolean;
}

export interface TaskRecord {
  id: number;
  task_code: string;
  title: string;
  description: string;
  project_id: number | null;
  project_name: string;
  priority: string;
  status: string;
  progress: number;
  department: string | null;
  task_type: string;
  assignee_id: number | null;
  assignee_name: string | null;
  assignees: Array<{ id?: number; name: string }>;
  reviewer_id?: number | null;
  reviewer_name?: string | null;
  labels: string[];
  tags: string[];
  custom_fields: Record<string, any>;
  checklist: ChecklistItem[];
  dependencies: number[];
  watchers: Array<{ id?: number; name: string }>;
  attachments: any[];
  recurrence_rule: RecurrenceRule | null;
  approval_state: string;
  estimated_hours: number;
  actual_hours: number;
  is_backlog: boolean;
  is_archived: boolean;
  position: number;
  parent_task_id: number | null;
  start_date: string | null;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  subtask_count?: number;
  subtask_completed_count?: number;
  checklist_total?: number;
  checklist_done?: number;
  comment_count?: number;
  submitted_at?: string | null;
  submitted_by_name?: string | null;
  approved_at?: string | null;
  approved_by_name?: string | null;
  latest_review_comment?: string | null;
  submission_summary?: string | null;
  submission_attachments?: any[];
  rejected_at?: string | null;
  rejected_by_name?: string | null;
  rejection_reason?: string | null;
  review_round?: number;
  version?: number;
  created_by_name?: string | null;
  // Expanded detail fields
  comments?: Array<{ id: number; author_name: string; comment: string; created_at: string }>;
  subtasks?: TaskRecord[];
  checklists?: TaskChecklistRecord[];
  activity?: Array<{ id: number; actor_name: string; action: string; details: string; created_at: string }>;
  review_history?: TaskReviewHistoryEntry[];
  time_logs?: Array<{ id: number; user_name: string; hours: number; note: string; logged_at: string }>;
  permissions?: TaskPermissions;
}

export interface TaskTemplate {
  id: number;
  name: string;
  description: string;
  default_priority: string;
  default_status: string;
  task_type: string;
  estimated_hours: number;
  labels: string[];
  tags: string[];
  checklist: ChecklistItem[];
}

export interface TaskSavedView {
  id: number;
  name: string;
  view_mode: string;
  filters: Record<string, any>;
  is_shared: boolean;
}

export interface TaskSettings {
  require_approval_on_complete: boolean;
  auto_assign_enabled: boolean;
  default_assignee_id?: number | null;
  notify_on_assign: boolean;
  notify_on_status_change: boolean;
  notify_on_comment: boolean;
  notify_on_overdue: boolean;
  default_priority: string;
  default_status: string;
}

export interface TaskMetaResponse {
  statuses: TaskStatusConfig[];
  labels: TaskLabelConfig[];
  customFields: TaskCustomField[];
  templates: TaskTemplate[];
  savedViews: TaskSavedView[];
  settings: TaskSettings;
  summary: {
    total: number;
    in_progress: number;
    completed: number;
    overdue: number;
    backlog: number;
    recurring: number;
    total_estimated_hours: number;
    total_actual_hours: number;
  };
}

export type ViewMode =
  | 'overview'
  | 'list'
  | 'board'
  | 'review'
  | 'calendar'
  | 'timeline'
  | 'workload'
  | 'backlog'
  | 'recurring'
  | 'templates'
  | 'reports'
  | 'settings';

export const PRIORITIES = ['URGENT', 'HIGH', 'NORMAL', 'LOW'] as const;

export function getPriorityBadge(priority: string): { bg: string; text: string; dot: string } {
  const p = String(priority || 'NORMAL').toUpperCase();
  if (p === 'URGENT') return { bg: 'bg-rose-50 border-rose-200', text: 'text-[#DC4545]', dot: 'bg-[#DC4545]' };
  if (p === 'HIGH') return { bg: 'bg-amber-50 border-amber-200', text: 'text-[#B47814]', dot: 'bg-[#E9A23B]' };
  if (p === 'LOW') return { bg: 'bg-emerald-50 border-emerald-200', text: 'text-[#16A58A]', dot: 'bg-[#16A58A]' };
  return { bg: 'bg-indigo-50 border-indigo-200', text: 'text-[#7157DB]', dot: 'bg-[#7157DB]' };
}

export function getStatusColor(status: string, statuses: TaskStatusConfig[]): string {
  const key = String(status || '').toUpperCase();
  const found = statuses.find((s) => s.status_key.toUpperCase() === key);
  return found?.color || '#64748B';
}

export function formatDateShort(val?: string | null): string {
  if (!val) return '—';
  const str = String(val).slice(0, 10);
  const d = new Date(`${str}T00:00:00`);
  if (isNaN(d.getTime())) return str;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function isTaskOverdue(task: TaskRecord): boolean {
  if (!task.due_date) return false;
  const st = String(task.status || '').toUpperCase();
  if (st === 'COMPLETED' || st === 'CANCELLED') return false;
  const due = String(task.due_date).slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  return due < today;
}
