'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Layers,
  GitBranch,
  MessageSquare,
  Calendar as CalendarIcon,
  Plus,
  Trash2,
  Copy,
  Repeat,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Play,
  Settings as SettingsIcon,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { apiJson } from '@/lib/api';
import { showGlobalToast } from '@/components/Header';
import {
  PRIORITIES,
  TaskCustomField,
  TaskLabelConfig,
  TaskMetaResponse,
  TaskRecord,
  TaskSettings,
  TaskStatusConfig,
  TaskTemplate,
  formatDateShort,
  getPriorityBadge,
  getStatusColor,
  isTaskOverdue,
} from './types';

// ======================== 1. OVERVIEW VIEW ========================
export function OverviewView({
  tasks,
  statuses,
  meta,
  onSelectTask,
  onSwitchView,
  onOpenCreate,
}: {
  tasks: TaskRecord[];
  statuses: TaskStatusConfig[];
  meta: TaskMetaResponse | null;
  onSelectTask: (id: number) => void;
  onSwitchView: (v: any) => void;
  onOpenCreate: () => void;
}) {
  const statusData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tasks) {
      const k = String(t.status || 'OPEN').toUpperCase();
      counts[k] = (counts[k] || 0) + 1;
    }
    return statuses
      .map((s) => ({ name: s.label, value: counts[s.status_key.toUpperCase()] || 0, color: s.color }))
      .filter((x) => x.value > 0);
  }, [tasks, statuses]);

  const priorityData = useMemo(() => {
    const map: Record<string, { name: string; count: number; fill: string }> = {
      URGENT: { name: 'Urgent', count: 0, fill: '#DC4545' },
      HIGH: { name: 'High', count: 0, fill: '#E9A23B' },
      NORMAL: { name: 'Normal', count: 0, fill: '#7157DB' },
      LOW: { name: 'Low', count: 0, fill: '#16A58A' },
    };
    for (const t of tasks) {
      const p = String(t.priority || 'NORMAL').toUpperCase();
      const key = p === 'MEDIUM' ? 'NORMAL' : p;
      if (map[key]) map[key].count++;
    }
    return Object.values(map);
  }, [tasks]);

  const overdueTasks = tasks.filter(isTaskOverdue);
  const completedCount = tasks.filter((t) => String(t.status).toUpperCase() === 'COMPLETED').length;
  const activeCount = tasks.filter((t) => ['IN PROGRESS', 'UNDER REVIEW', 'TESTING'].includes(String(t.status).toUpperCase())).length;
  const completionRate = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <h3 className="text-sm font-bold text-[#101526] mb-3">Status Distribution</h3>
          <div className="h-[240px]">
            {statusData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No task data</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={3}>
                    {statusData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="flex flex-wrap gap-2 mt-2">
            {statusData.map((s) => (
              <span key={s.name} className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 bg-slate-50 px-2 py-0.5 rounded-full">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name}: <strong>{s.value}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <h3 className="text-sm font-bold text-[#101526] mb-3">Tasks by Priority</h3>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={priorityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                  {priorityData.map((entry, i) => (
                    <Cell key={i} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Overdue & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#101526] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#DC4545]" /> Overdue Tasks
            </h3>
            <button onClick={() => onSwitchView('list')} className="text-xs font-semibold text-[#7157DB] hover:underline">
              View All
            </button>
          </div>
          {overdueTasks.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">All tasks are on schedule. Great work!</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {overdueTasks.slice(0, 6).map((t) => (
                <div
                  key={t.id}
                  onClick={() => onSelectTask(t.id)}
                  className="py-2.5 flex items-center justify-between hover:bg-slate-50 px-2 rounded-lg cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-slate-400">{t.task_code}</span>
                      <span className="text-xs font-semibold text-slate-800 truncate">{t.title}</span>
                    </div>
                    <span className="text-[11px] text-slate-500">{t.project_name} · {t.assignee_name || 'Unassigned'}</span>
                  </div>
                  <span className="text-[11px] font-bold text-[#DC4545] bg-rose-50 px-2 py-0.5 rounded-full shrink-0">
                    Due {formatDateShort(t.due_date)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#101526] text-white rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#7157DB]/25 text-[#36C8AE] text-[10px] font-bold mb-3">
              <Sparkles className="w-3 h-3" /> NEXUS WORKSPACE
            </div>
            <h3 className="text-base font-bold">Capacity Summary</h3>
            <p className="text-xs text-slate-400 mt-1">
              {Number(meta?.summary?.total_actual_hours || 0)}h logged against{' '}
              {Number(meta?.summary?.total_estimated_hours || 0)}h estimated across active tasks.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-5">
            <button onClick={onOpenCreate} className="py-2 rounded-xl bg-[#7157DB] hover:bg-[#5f47c4] text-xs font-bold">
              + New Task
            </button>
            <button onClick={() => onSwitchView('board')} className="py-2 rounded-xl bg-[#191F35] hover:bg-[#292052] text-xs font-semibold border border-white/10">
              Open Kanban
            </button>
            <button onClick={() => onSwitchView('workload')} className="py-2 rounded-xl bg-[#191F35] hover:bg-[#292052] text-xs font-semibold border border-white/10">
              Team Workload
            </button>
            <button onClick={() => onSwitchView('templates')} className="py-2 rounded-xl bg-[#191F35] hover:bg-[#292052] text-xs font-semibold border border-white/10">
              Templates
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ======================== 2. LIST VIEW ========================
export function ListView({
  tasks,
  statuses,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onSelectTask,
  onInlineUpdate,
  onBulkAction,
  isBacklogMode = false,
}: {
  tasks: TaskRecord[];
  statuses: TaskStatusConfig[];
  selectedIds: number[];
  onToggleSelect: (id: number) => void;
  onSelectAll: (checked: boolean) => void;
  onSelectTask: (id: number) => void;
  onInlineUpdate: (id: number, patch: Record<string, any>) => void;
  onBulkAction: (action: string, value?: string) => void;
  isBacklogMode?: boolean;
}) {
  return (
    <div className="space-y-3">
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[#101526] text-white text-xs">
          <span className="font-bold">{selectedIds.length} task(s) selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  onBulkAction('status', e.target.value);
                  e.target.value = '';
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-[#191F35] border border-white/15 text-xs text-white"
            >
              <option value="">Set Status...</option>
              {statuses.map((s) => (
                <option key={s.status_key} value={s.status_key}>{s.label}</option>
              ))}
            </select>
            <button onClick={() => onBulkAction('status', 'COMPLETED')} className="px-2.5 py-1 rounded-lg bg-[#16A58A] font-semibold">
              Mark Done
            </button>
            {isBacklogMode && (
              <button onClick={() => onBulkAction('promote_from_backlog')} className="px-2.5 py-1 rounded-lg bg-[#7157DB] font-semibold">
                Move to Active
              </button>
            )}
            <button onClick={() => onBulkAction('archive')} className="px-2.5 py-1 rounded-lg bg-amber-600 font-semibold">
              Archive
            </button>
            <button onClick={() => onBulkAction('delete')} className="px-2.5 py-1 rounded-lg bg-[#DC4545] font-semibold">
              Delete
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/70 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={tasks.length > 0 && tasks.every((t) => selectedIds.includes(t.id))}
                    onChange={(e) => onSelectAll(e.target.checked)}
                    className="rounded border-slate-300 text-[#7157DB]"
                  />
                </th>
                <th className="py-3 px-3">Task</th>
                <th className="py-3 px-3">Project</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Priority</th>
                <th className="py-3 px-3">Assignee</th>
                <th className="py-3 px-3">Due</th>
                <th className="py-3 px-3">Hours</th>
                <th className="py-3 px-3 min-w-[110px]">Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {tasks.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No tasks match your current filters.
                  </td>
                </tr>
              ) : (
                tasks.map((task) => {
                  const overdue = isTaskOverdue(task);
                  const sColor = getStatusColor(task.status, statuses);
                  const pBadge = getPriorityBadge(task.priority);
                  return (
                    <tr
                      key={task.id}
                      onClick={() => onSelectTask(task.id)}
                      className="hover:bg-[#F4F6FB]/70 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(task.id)}
                          onChange={() => onToggleSelect(task.id)}
                          className="rounded border-slate-300 text-[#7157DB]"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] font-bold text-slate-400 shrink-0">{task.task_code}</span>
                          <span className="font-semibold text-[#101526] truncate max-w-[260px]">{task.title}</span>
                          {task.recurrence_rule && <Repeat className="w-3 h-3 text-[#7157DB] shrink-0" />}
                        </div>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          {(task.labels || []).slice(0, 3).map((l) => (
                            <span key={l} className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                              {l}
                            </span>
                          ))}
                          {Number(task.subtask_count || 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                              <GitBranch className="w-2.5 h-2.5" /> {task.subtask_completed_count || 0}/{task.subtask_count}
                            </span>
                          )}
                          {Number(task.comment_count || 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                              <MessageSquare className="w-2.5 h-2.5" /> {task.comment_count}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600 font-medium whitespace-nowrap">
                        {task.project_name || 'Internal'}
                      </td>
                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={String(task.status).toUpperCase()}
                          onChange={(e) => onInlineUpdate(task.id, { status: e.target.value })}
                          className="text-[10px] font-bold text-white px-2.5 py-1 rounded-full cursor-pointer focus:outline-none"
                          style={{ backgroundColor: sColor }}
                        >
                          {statuses.map((s) => (
                            <option key={s.status_key} value={s.status_key} className="bg-white text-slate-900">
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={String(task.priority).toUpperCase()}
                          onChange={(e) => onInlineUpdate(task.id, { priority: e.target.value })}
                          className={`text-[10px] font-bold px-2 py-1 rounded-full border cursor-pointer focus:outline-none ${pBadge.bg} ${pBadge.text}`}
                        >
                          {PRIORITIES.map((p) => (
                            <option key={p} value={p} className="bg-white text-slate-900">{p}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3 text-slate-700 font-medium whitespace-nowrap">
                        {task.assignee_name || 'Unassigned'}
                      </td>
                      <td className={`py-3 px-3 whitespace-nowrap font-medium ${overdue ? 'text-[#DC4545] font-bold' : 'text-slate-600'}`}>
                        {formatDateShort(task.due_date)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                        {Number(task.actual_hours || 0)}/{Number(task.estimated_hours || 0)}h
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${task.progress}%`,
                                backgroundColor: task.progress >= 100 ? '#16A58A' : '#7157DB',
                              }}
                            />
                          </div>
                          <span className="font-mono text-[10px] font-bold text-slate-500 w-7">{task.progress}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ======================== 3. BOARD (KANBAN) VIEW ========================
export function BoardView({
  tasks,
  statuses,
  onSelectTask,
  onMoveTask,
  onQuickCreate,
}: {
  tasks: TaskRecord[];
  statuses: TaskStatusConfig[];
  onSelectTask: (id: number) => void;
  onMoveTask: (taskId: number, newStatus: string) => void;
  onQuickCreate: (statusKey: string) => void;
}) {
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  return (
    <div className="flex gap-4 overflow-x-auto pb-4 min-h-[60vh]">
      {statuses.map((col) => {
        const colTasks = tasks.filter((t) => String(t.status || 'OPEN').toUpperCase() === col.status_key.toUpperCase());
        const isOver = dragOverCol === col.status_key;

        return (
          <div
            key={col.status_key}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverCol(col.status_key);
            }}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverCol(null);
              const id = draggingId || Number(e.dataTransfer.getData('text/plain'));
              if (id) onMoveTask(id, col.status_key);
              setDraggingId(null);
            }}
            className={`w-[285px] shrink-0 rounded-2xl flex flex-col border transition-colors ${
              isOver ? 'bg-purple-50/70 border-[#7157DB] ring-2 ring-[#7157DB]/20' : 'bg-[#F4F6FB] border-slate-200/70'
            }`}
          >
            <div className="px-3.5 py-3 flex items-center justify-between border-b border-slate-200/60">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: col.color }} />
                <span className="text-xs font-bold text-[#101526]">{col.label}</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white text-slate-600 border border-slate-200">
                  {colTasks.length}
                </span>
              </div>
              <button
                onClick={() => onQuickCreate(col.status_key)}
                className="p-1 rounded-lg hover:bg-white text-slate-400 hover:text-[#7157DB]"
                title={`Add task in ${col.label}`}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-2.5 space-y-2.5 flex-1 overflow-y-auto max-h-[65vh]">
              {colTasks.map((task) => {
                const pBadge = getPriorityBadge(task.priority);
                const overdue = isTaskOverdue(task);
                return (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggingId(task.id);
                      e.dataTransfer.setData('text/plain', String(task.id));
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverCol(null);
                    }}
                    onClick={() => onSelectTask(task.id)}
                    className={`bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-[#7157DB]/40 transition-all cursor-grab active:cursor-grabbing space-y-2.5 ${
                      draggingId === task.id ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold text-slate-400">{task.task_code}</span>
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${pBadge.bg} ${pBadge.text}`}>
                        {task.priority}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-[#101526] leading-snug">{task.title}</h4>
                    <div className="text-[11px] text-slate-500 truncate">{task.project_name || 'Internal'}</div>
                    {(task.labels || []).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {task.labels.slice(0, 2).map((l) => (
                          <span key={l} className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {l}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[10px] text-slate-500">
                      <span className="font-medium truncate max-w-[120px]">{task.assignee_name || 'Unassigned'}</span>
                      <span className={`font-semibold ${overdue ? 'text-[#DC4545]' : ''}`}>
                        {formatDateShort(task.due_date)}
                      </span>
                    </div>
                  </div>
                );
              })}
              {colTasks.length === 0 && (
                <div className="py-8 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  Drop task here
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ======================== 4. CALENDAR VIEW ========================
export function CalendarView({
  tasks,
  statuses,
  onSelectTask,
}: {
  tasks: TaskRecord[];
  statuses: TaskStatusConfig[];
  onSelectTask: (id: number) => void;
}) {
  const [cursor, setCursor] = useState(() => new Date());
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const tasksByDate = useMemo(() => {
    const map: Record<string, TaskRecord[]> = {};
    for (const t of tasks) {
      if (!t.due_date) continue;
      const key = String(t.due_date).slice(0, 10);
      if (!map[key]) map[key] = [];
      map[key].push(t);
    }
    return map;
  }, [tasks]);

  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const monthLabel = cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
      <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#101526] flex items-center gap-2">
          <CalendarIcon className="w-4 h-4 text-[#7157DB]" /> {monthLabel}
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCursor(new Date())}
            className="px-3 py-1 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50"
          >
            Today
          </button>
          <button
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="py-2 px-2 text-center border-r last:border-r-0 border-slate-100">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {cells.map((day, idx) => {
          const dateKey = day
            ? `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
            : '';
          const dayTasks = dateKey ? tasksByDate[dateKey] || [] : [];
          const isToday = dateKey === todayStr;

          return (
            <div
              key={idx}
              className={`min-h-[108px] p-1.5 border-r border-b border-slate-100 ${
                day ? 'bg-white' : 'bg-slate-50/60'
              }`}
            >
              {day && (
                <>
                  <span
                    className={`inline-flex w-6 h-6 items-center justify-center rounded-full text-[11px] font-bold mb-1 ${
                      isToday ? 'bg-[#7157DB] text-white' : 'text-slate-600'
                    }`}
                  >
                    {day}
                  </span>
                  <div className="space-y-1">
                    {dayTasks.slice(0, 3).map((t) => (
                      <button
                        key={t.id}
                        onClick={() => onSelectTask(t.id)}
                        className="w-full text-left text-[10px] font-semibold text-white px-1.5 py-0.5 rounded truncate block hover:opacity-90"
                        style={{ backgroundColor: getStatusColor(t.status, statuses) }}
                        title={t.title}
                      >
                        {t.title}
                      </button>
                    ))}
                    {dayTasks.length > 3 && (
                      <span className="text-[10px] text-slate-400 font-semibold pl-1">+{dayTasks.length - 3} more</span>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ======================== 5. TIMELINE / GANTT VIEW ========================
export function TimelineView({
  tasks,
  statuses,
  onSelectTask,
}: {
  tasks: TaskRecord[];
  statuses: TaskStatusConfig[];
  onSelectTask: (id: number) => void;
}) {
  const dated = tasks.filter((t) => t.start_date || t.due_date);
  const today = new Date();
  const minDate = new Date(today);
  minDate.setDate(today.getDate() - 10);
  const maxDate = new Date(today);
  maxDate.setDate(today.getDate() + 20);
  const spanMs = maxDate.getTime() - minDate.getTime();

  const pct = (dStr?: string | null, fallbackOffset = 0) => {
    const d = dStr ? new Date(`${String(dStr).slice(0, 10)}T00:00:00`) : new Date(today.getTime() + fallbackOffset * 86400000);
    return Math.max(0, Math.min(100, ((d.getTime() - minDate.getTime()) / spanMs) * 100));
  };
  const todayPct = pct(today.toISOString().slice(0, 10));

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
      <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#101526]">Timeline &amp; Gantt Schedule (30-Day Window)</h3>
        <span className="text-[11px] font-semibold text-[#7157DB]">Today line highlighted</span>
      </div>
      <div className="divide-y divide-slate-100">
        {dated.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">No tasks have start/due dates assigned.</div>
        ) : (
          dated.map((t) => {
            const left = pct(t.start_date || t.due_date, -2);
            const right = pct(t.due_date || t.start_date, 2);
            const width = Math.max(6, right - left);
            const color = getStatusColor(t.status, statuses);

            return (
              <div
                key={t.id}
                onClick={() => onSelectTask(t.id)}
                className="flex items-center px-5 py-3 hover:bg-slate-50 cursor-pointer gap-4"
              >
                <div className="w-56 shrink-0 min-w-0">
                  <div className="text-xs font-semibold text-[#101526] truncate">{t.title}</div>
                  <div className="text-[10px] text-slate-400">
                    {formatDateShort(t.start_date)} → {formatDateShort(t.due_date)}
                  </div>
                </div>
                <div className="flex-1 h-7 bg-slate-100/80 rounded-lg relative overflow-hidden">
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#DC4545]/70 z-10"
                    style={{ left: `${todayPct}%` }}
                  />
                  <div
                    className="absolute top-1 bottom-1 rounded-md text-[10px] text-white font-bold flex items-center px-2 truncate shadow-xs"
                    style={{ left: `${left}%`, width: `${width}%`, backgroundColor: color }}
                  >
                    {t.progress}%
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// ======================== 6. WORKLOAD VIEW ========================
export function WorkloadView({ tasks }: { tasks: TaskRecord[] }) {
  const byMember = useMemo(() => {
    const map: Record<string, { name: string; active: number; completed: number; overdue: number; est: number; act: number }> = {};
    for (const t of tasks) {
      const name = t.assignee_name || 'Unassigned';
      if (!map[name]) map[name] = { name, active: 0, completed: 0, overdue: 0, est: 0, act: 0 };
      const st = String(t.status).toUpperCase();
      if (st === 'COMPLETED') map[name].completed++;
      else if (st !== 'CANCELLED') map[name].active++;
      if (isTaskOverdue(t)) map[name].overdue++;
      map[name].est += Number(t.estimated_hours || 0);
      map[name].act += Number(t.actual_hours || 0);
    }
    return Object.values(map).sort((a, b) => b.active - a.active);
  }, [tasks]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {byMember.map((m) => {
        const capacityPct = Math.min(100, Math.round((m.est / 40) * 100));
        return (
          <div key={m.name} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#292052] to-[#7157DB] text-white text-xs font-bold flex items-center justify-center">
                  {m.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#101526]">{m.name}</h4>
                  <span className="text-[11px] text-slate-500">{m.est}h estimated · {m.act}h logged</span>
                </div>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${capacityPct >= 90 ? 'bg-rose-50 text-[#DC4545]' : 'bg-emerald-50 text-[#16A58A]'}`}>
                {capacityPct}% cap
              </span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${capacityPct}%`, backgroundColor: capacityPct >= 90 ? '#DC4545' : '#7157DB' }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1">
              <div className="p-2 rounded-lg bg-slate-50">
                <div className="font-bold text-[#101526]">{m.active}</div>
                <div className="text-[10px] text-slate-400">Active</div>
              </div>
              <div className="p-2 rounded-lg bg-emerald-50">
                <div className="font-bold text-[#16A58A]">{m.completed}</div>
                <div className="text-[10px] text-slate-500">Done</div>
              </div>
              <div className="p-2 rounded-lg bg-rose-50">
                <div className="font-bold text-[#DC4545]">{m.overdue}</div>
                <div className="text-[10px] text-slate-500">Overdue</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ======================== 7. TEMPLATES VIEW ========================
export function TemplatesView({
  templates,
  onRefresh,
  onTaskCreated,
}: {
  templates: TaskTemplate[];
  onRefresh: () => void;
  onTaskCreated: () => void;
}) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [hours, setHours] = useState('4');

  const handleUse = async (tpl: TaskTemplate) => {
    try {
      await apiJson(`/api/tasks/config/templates/${tpl.id}/use`, { method: 'POST', body: JSON.stringify({}) });
      showGlobalToast('Task Created', `Created task from "${tpl.name}"`, 'success');
      onTaskCreated();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to use template', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await apiJson('/api/tasks/config/templates', {
      method: 'POST',
      body: JSON.stringify({ name: name.trim(), description: desc.trim(), estimated_hours: Number(hours || 4) }),
    });
    setName('');
    setDesc('');
    showGlobalToast('Template Saved', 'Reusable task template created', 'success');
    onRefresh();
  };

  const handleDelete = async (id: number) => {
    await apiJson(`/api/tasks/config/templates/${id}`, { method: 'DELETE' });
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New template name..."
          className="flex-1 min-w-[180px] px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50"
          required
        />
        <input
          type="text"
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Short description..."
          className="flex-1 min-w-[200px] px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50"
        />
        <input
          type="number"
          value={hours}
          onChange={(e) => setHours(e.target.value)}
          className="w-20 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50"
          placeholder="Hrs"
        />
        <button type="submit" className="px-4 py-2 rounded-xl bg-[#7157DB] text-white text-xs font-bold hover:bg-[#5e46c4]">
          + Save Template
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {templates.map((tpl) => (
          <div key={tpl.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-sm font-bold text-[#101526]">{tpl.name}</h4>
                <button onClick={() => handleDelete(tpl.id)} className="text-slate-300 hover:text-[#DC4545]">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-1">{tpl.description || 'Reusable workflow template.'}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{tpl.default_priority}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-[#7157DB]">{tpl.estimated_hours}h est</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-[#16A58A]">
                  {(tpl.checklist || []).length} steps
                </span>
              </div>
            </div>
            <button
              onClick={() => handleUse(tpl)}
              className="w-full py-2 rounded-xl bg-[#101526] hover:bg-[#292052] text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 text-[#36C8AE]" /> Create Task from Template
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ======================== 8. REPORTS VIEW ========================
export function ReportsView() {
  const [report, setReport] = useState<any>(null);

  useEffect(() => {
    apiJson('/api/tasks/reports').then(setReport).catch(() => {});
  }, []);

  if (!report) {
    return <div className="bg-white rounded-2xl p-12 text-center text-xs text-slate-400 border border-slate-200">Loading task analytics...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Tasks', value: report.totals?.total || 0 },
          { label: 'Completed', value: report.totals?.completed || 0 },
          { label: 'Avg Progress', value: `${report.totals?.avg_progress || 0}%` },
          { label: 'Actual / Est Hours', value: `${report.totals?.actual_hours || 0} / ${report.totals?.estimated_hours || 0}h` },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <span className="text-[11px] font-semibold text-slate-500">{k.label}</span>
            <p className="text-xl font-bold text-[#101526] mt-1">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
        <h3 className="text-sm font-bold text-[#101526] mb-3">Tasks by Project</h3>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={report.byProject || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="project" tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="total" name="Total" fill="#7157DB" radius={[6, 6, 0, 0]} />
              <Bar dataKey="completed" name="Completed" fill="#36C8AE" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

// ======================== 9. SETTINGS VIEW ========================
export function SettingsView({
  statuses,
  labels,
  customFields,
  settings,
  onRefresh,
}: {
  statuses: TaskStatusConfig[];
  labels: TaskLabelConfig[];
  customFields: TaskCustomField[];
  settings: TaskSettings;
  onRefresh: () => void;
}) {
  const [newStatus, setNewStatus] = useState('');
  const [newStatusColor, setNewStatusColor] = useState('#7157DB');
  const [newLabel, setNewLabel] = useState('');
  const [newLabelColor, setNewLabelColor] = useState('#36C8AE');
  const [newField, setNewField] = useState('');
  const [newFieldType, setNewFieldType] = useState<'text' | 'number' | 'date'>('text');

  const addStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStatus.trim()) return;
    try {
      await apiJson('/api/tasks/config/statuses', {
        method: 'POST',
        body: JSON.stringify({ label: newStatus.trim(), color: newStatusColor }),
      });
      setNewStatus('');
      showGlobalToast('Status Added', 'Workflow status saved', 'success');
      onRefresh();
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    }
  };

  const addLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    await apiJson('/api/tasks/config/labels', {
      method: 'POST',
      body: JSON.stringify({ name: newLabel.trim(), color: newLabelColor }),
    });
    setNewLabel('');
    showGlobalToast('Label Added', 'Task label saved', 'success');
    onRefresh();
  };

  const addField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newField.trim()) return;
    try {
      await apiJson('/api/tasks/config/custom-fields', {
        method: 'POST',
        body: JSON.stringify({ label: newField.trim(), field_type: newFieldType }),
      });
      setNewField('');
      showGlobalToast('Custom Field Added', 'Available in task creation modal', 'success');
      onRefresh();
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    }
  };

  const toggleSetting = async (key: keyof TaskSettings) => {
    try {
      await apiJson('/api/tasks/config/settings', {
        method: 'PUT',
        body: JSON.stringify({ ...settings, [key]: !settings[key] }),
      });
      onRefresh();
      showGlobalToast('Updated', 'Task workflow setting saved', 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Statuses */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <h3 className="text-sm font-bold text-[#101526] flex items-center gap-2">
          <SettingsIcon className="w-4 h-4 text-[#7157DB]" /> Custom Statuses
        </h3>
        <form onSubmit={addStatus} className="flex gap-2">
          <input
            type="text"
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value)}
            placeholder="New status name..."
            className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50"
          />
          <input type="color" value={newStatusColor} onChange={(e) => setNewStatusColor(e.target.value)} className="w-9 h-8 rounded border border-slate-200" />
          <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#7157DB] text-white text-xs font-bold">Add</button>
        </form>
        <div className="space-y-1.5">
          {statuses.map((s) => (
            <div key={s.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: s.color }} />
                <span className="font-semibold text-slate-800">{s.label}</span>
                <span className="text-[10px] text-slate-400 font-mono">({s.status_key})</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Labels */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <h3 className="text-sm font-bold text-[#101526]">Custom Labels</h3>
        <form onSubmit={addLabel} className="flex gap-2">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="New label..."
            className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50"
          />
          <input type="color" value={newLabelColor} onChange={(e) => setNewLabelColor(e.target.value)} className="w-9 h-8 rounded border border-slate-200" />
          <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#36C8AE] text-[#101526] text-xs font-bold">Add</button>
        </form>
        <div className="flex flex-wrap gap-2">
          {labels.map((l) => (
            <span key={l.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: l.color }}>
              {l.name}
            </span>
          ))}
        </div>

        {/* Custom fields */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <h4 className="text-xs font-bold text-[#101526]">Custom Fields</h4>
          <form onSubmit={addField} className="flex gap-2">
            <input
              type="text"
              value={newField}
              onChange={(e) => setNewField(e.target.value)}
              placeholder="Field label..."
              className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50"
            />
            <select value={newFieldType} onChange={(e) => setNewFieldType(e.target.value as any)} className="px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50">
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="date">Date</option>
            </select>
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#101526] text-white text-xs font-bold">Add</button>
          </form>
          <div className="space-y-1">
            {customFields.length === 0 ? (
              <p className="text-[11px] text-slate-400">No custom fields configured yet.</p>
            ) : (
              customFields.map((cf) => (
                <div key={cf.id} className="flex items-center justify-between text-xs px-3 py-1.5 bg-slate-50 rounded-lg">
                  <span className="font-semibold text-slate-700">{cf.label}</span>
                  <span className="text-[10px] font-mono text-slate-400 uppercase">{cf.field_type}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Workflow & Notification Rules */}
      <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#101526]">Workflow, Approval &amp; Notification Rules</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { key: 'require_approval_on_complete', label: 'Require approval before completing tasks' },
            { key: 'auto_assign_enabled', label: 'Enable automatic task assignment' },
            { key: 'notify_on_assign', label: 'Notify user on task assignment' },
            { key: 'notify_on_status_change', label: 'Notify watchers on status change' },
            { key: 'notify_on_comment', label: 'Notify on new comments & @mentions' },
            { key: 'notify_on_overdue', label: 'Send overdue reminder notifications' },
          ].map((item) => {
            const on = Boolean(settings[item.key as keyof TaskSettings]);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleSetting(item.key as keyof TaskSettings)}
                className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 text-xs transition-all ${
                  on ? 'bg-purple-50 border-[#7157DB]/40 text-[#292052] font-semibold' : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <span>{item.label}</span>
                <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${on ? 'bg-[#7157DB] text-white' : 'bg-slate-200 text-transparent'}`}>
                  <Check className="w-3 h-3" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
