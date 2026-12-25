'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Play,
  Send,
  RotateCcw,
  MessageSquareWarning,
  CheckCircle2,
} from 'lucide-react';
import { apiJson } from '@/lib/api';
import { showGlobalToast } from '@/components/Header';
import {
  PRIORITIES,
  TaskRecord,
  TaskStatusConfig,
  formatDateShort,
  getPriorityBadge,
  getStatusColor,
} from './types';

type SortKey = 'task_code' | 'title' | 'project_name' | 'priority' | 'start_date' | 'due_date' | 'progress' | 'status';

interface UnifiedTasksTableProps {
  mode: 'all' | 'mine';
  tasks: TaskRecord[];
  statuses: TaskStatusConfig[];
  projects: Array<{ id: number; title: string }>;
  loading: boolean;
  onOpenTask: (taskId: number) => void;
  onRefresh: () => void;
}

const PRIORITY_RANK: Record<string, number> = {
  URGENT: 4,
  HIGH: 3,
  NORMAL: 2,
  MEDIUM: 2,
  LOW: 1,
};

function calcSubtaskPct(t: TaskRecord): number {
  const total = Number(t.subtask_count || 0);
  if (total === 0) return 0;
  return Math.round((Number(t.subtask_completed_count || 0) / total) * 100);
}

function calcChecklistPct(t: TaskRecord): number {
  const dbTotal = Number(t.checklist_total || 0);
  if (dbTotal > 0) {
    return Math.round((Number(t.checklist_done || 0) / dbTotal) * 100);
  }
  const legacy = Array.isArray(t.checklist) ? t.checklist : [];
  if (legacy.length === 0) return 0;
  return Math.round((legacy.filter((c) => c.done).length / legacy.length) * 100);
}

function MiniProgress({ pct, subLabel }: { pct: number; subLabel: string }) {
  return (
    <div className="min-w-[84px] space-y-1">
      <div className="flex items-center justify-between text-[10px] font-semibold">
        <span className="text-slate-500">{subLabel}</span>
        <span className="text-[#101526] tabular-nums">{pct}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#7157DB] to-[#36C8AE] transition-all"
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>
    </div>
  );
}

export default function UnifiedTasksTable({
  mode,
  tasks,
  statuses,
  projects,
  loading,
  onOpenTask,
  onRefresh,
}: UnifiedTasksTableProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [projectFilter, setProjectFilter] = useState('All');
  const [dueFilter, setDueFilter] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('task_code');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<number | null>(null);
  const pageSize = 12;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (statusFilter !== 'All' && String(t.status || '').toUpperCase() !== statusFilter.toUpperCase()) return false;
      if (priorityFilter !== 'All' && String(t.priority || '').toUpperCase() !== priorityFilter.toUpperCase()) return false;
      if (projectFilter !== 'All' && String(t.project_id || '') !== projectFilter) return false;
      if (dueFilter && (!t.due_date || String(t.due_date).slice(0, 10) !== dueFilter)) return false;
      if (q) {
        const hay = `${t.task_code || ''} ${t.title || ''} ${t.project_name || ''} ${t.assignee_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'priority') {
        cmp = (PRIORITY_RANK[String(a.priority).toUpperCase()] || 0) - (PRIORITY_RANK[String(b.priority).toUpperCase()] || 0);
      } else if (sortKey === 'progress') {
        cmp = Number(a.progress || 0) - Number(b.progress || 0);
      } else {
        cmp = String(a[sortKey] || '').localeCompare(String(b[sortKey] || ''));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [tasks, search, statusFilter, priorityFilter, projectFilter, dueFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const runTransition = async (task: TaskRecord, action: string, label: string) => {
    setBusyId(task.id);
    try {
      await apiJson(`/api/tasks/${task.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({ action, expected_version: task.version }),
      });
      showGlobalToast('Status Updated', `${task.task_code}: ${label}`, 'success');
      onRefresh();
    } catch (err: any) {
      showGlobalToast('Action Blocked', err.message || 'Transition failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const SortHeader = ({ label, k }: { label: string; k: SortKey }) => (
    <button
      type="button"
      onClick={() => toggleSort(k)}
      className="inline-flex items-center gap-1 hover:text-[#101526] transition-colors whitespace-nowrap"
    >
      <span>{label}</span>
      <ArrowUpDown className={`w-3 h-3 ${sortKey === k ? 'text-[#7157DB]' : 'text-slate-300'}`} />
    </button>
  );

  const colCount = mode === 'all' ? 11 : 10;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden w-full">
      {/* Unified Search & Filters Bar */}
      <div className="p-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search by Task ID or title..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#7157DB]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white font-medium text-slate-700"
        >
          <option value="All">All Statuses</option>
          {statuses.map((s) => (
            <option key={s.status_key} value={s.status_key}>{s.label}</option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white font-medium text-slate-700"
        >
          <option value="All">All Priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>

        <select
          value={projectFilter}
          onChange={(e) => { setProjectFilter(e.target.value); setPage(1); }}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white font-medium text-slate-700 max-w-[180px]"
        >
          <option value="All">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={String(p.id)}>{p.title}</option>
          ))}
        </select>

        <input
          type="date"
          value={dueFilter}
          onChange={(e) => { setDueFilter(e.target.value); setPage(1); }}
          className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-700"
          title="Filter by due date"
        />

        {(search || statusFilter !== 'All' || priorityFilter !== 'All' || projectFilter !== 'All' || dueFilter) && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatusFilter('All');
              setPriorityFilter('All');
              setProjectFilter('All');
              setDueFilter('');
              setPage(1);
            }}
            className="text-[11px] font-semibold text-[#7157DB] hover:underline px-2"
          >
            Reset
          </button>
        )}
      </div>

      {/* Full-width Table */}
      <div className="overflow-x-auto w-full">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
            <tr>
              <th className="px-3.5 py-3"><SortHeader label="Task ID" k="task_code" /></th>
              <th className="px-3.5 py-3"><SortHeader label="Task Title" k="title" /></th>
              <th className="px-3.5 py-3"><SortHeader label="Project" k="project_name" /></th>
              {mode === 'all' && <th className="px-3.5 py-3 whitespace-nowrap">Assigned Employees</th>}
              <th className="px-3.5 py-3 whitespace-nowrap">Assigned By</th>
              <th className="px-3.5 py-3"><SortHeader label="Priority" k="priority" /></th>
              <th className="px-3.5 py-3"><SortHeader label="Start Date" k="start_date" /></th>
              <th className="px-3.5 py-3"><SortHeader label="Due Date" k="due_date" /></th>
              <th className="px-3.5 py-3"><SortHeader label="Progress" k="progress" /></th>
              <th className="px-3.5 py-3"><SortHeader label="Status" k="status" /></th>
              <th className="px-3.5 py-3 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {loading && tasks.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="py-12 text-center text-slate-400">
                  Loading tasks...
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="py-12 text-center text-slate-400">
                  No tasks found matching your filters.
                </td>
              </tr>
            ) : (
              pageRows.map((t) => {
                const st = String(t.status || '').toUpperCase();
                const sColor = getStatusColor(st, statuses);
                const pBadge = getPriorityBadge(t.priority);
                const subTotal = Number(t.subtask_count || 0);
                const subDone = Number(t.subtask_completed_count || 0);
                const clTotal = Number(t.checklist_total || (Array.isArray(t.checklist) ? t.checklist.length : 0));
                const clDone = Number(
                  t.checklist_total !== undefined
                    ? (t.checklist_done || 0)
                    : (Array.isArray(t.checklist) ? t.checklist.filter((c) => c.done).length : 0)
                );
                const assigneeList = Array.isArray(t.assignees) && t.assignees.length > 0
                  ? t.assignees.map((a) => a.name).join(', ')
                  : (t.assignee_name || 'Unassigned');

                return (
                  <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-3.5 py-3 font-mono text-[11px] font-bold text-[#7157DB] whitespace-nowrap">
                      {t.task_code}
                    </td>

                    <td className="px-3.5 py-3 min-w-[200px] max-w-[280px]">
                      <button
                        type="button"
                        onClick={() => onOpenTask(t.id)}
                        className="text-left font-semibold text-[#101526] hover:text-[#7157DB] transition-colors line-clamp-2"
                      >
                        {t.title}
                      </button>
                      {t.rejection_reason && st === 'REJECTED' && (
                        <div className="mt-0.5 text-[10px] text-[#DC4545] truncate">
                          Rejected: {t.rejection_reason}
                        </div>
                      )}
                    </td>

                    <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">
                      {t.project_name || 'Internal'}
                    </td>

                    {mode === 'all' && (
                      <td className="px-3.5 py-3 text-slate-700 max-w-[180px] truncate" title={assigneeList}>
                        {assigneeList}
                      </td>
                    )}

                    <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">
                      {t.created_by_name || 'Admin'}
                    </td>

                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${pBadge.bg} ${pBadge.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${pBadge.dot}`} />
                        {t.priority}
                      </span>
                    </td>

                    <td className="px-3.5 py-3 text-slate-500 whitespace-nowrap">
                      {formatDateShort(t.start_date)}
                    </td>

                    <td className="px-3.5 py-3 text-slate-500 whitespace-nowrap">
                      {formatDateShort(t.due_date)}
                    </td>

                    <td className="px-3.5 py-3">
                      <MiniProgress pct={Number(t.progress || 0)} subLabel="Auto" />
                    </td>

                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <span
                        className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white"
                        style={{ backgroundColor: sColor }}
                      >
                        {st}
                      </span>
                    </td>

                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {mode === 'mine' && (st === 'TO DO' || st === 'OPEN') && (
                          <button
                            type="button"
                            disabled={busyId === t.id}
                            onClick={() => runTransition(t, 'start_task', 'Started')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7157DB] hover:bg-[#5E44C7] text-white text-[10px] font-bold disabled:opacity-50"
                          >
                            <Play className="w-3 h-3" /> Start
                          </button>
                        )}
                        {mode === 'mine' && st === 'IN PROGRESS' && (
                          <button
                            type="button"
                            disabled={busyId === t.id}
                            onClick={() => onOpenTask(t.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16A58A] hover:bg-[#128973] text-white text-[10px] font-bold disabled:opacity-50"
                          >
                            <Send className="w-3 h-3" /> Submit
                          </button>
                        )}
                        {mode === 'mine' && st === 'CHANGES REQUESTED' && (
                          <button
                            type="button"
                            disabled={busyId === t.id}
                            onClick={() => runTransition(t, 'resume_work', 'Resumed')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[#B47814] text-[10px] font-bold disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" /> Resume
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenTask(t.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[10px] font-semibold text-slate-700"
                        >
                          {st === 'CHANGES REQUESTED' ? (
                            <><MessageSquareWarning className="w-3 h-3 text-[#DC4545]" /> Feedback</>
                          ) : st === 'COMPLETED' ? (
                            <><CheckCircle2 className="w-3 h-3 text-[#16A58A]" /> View</>
                          ) : (
                            <><Eye className="w-3 h-3" /> View</>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between text-[11px] text-slate-500">
        <span>
          Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length} task(s)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="font-semibold text-[#101526] px-2">
            Page {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
