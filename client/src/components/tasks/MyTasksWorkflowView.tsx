'use client';

import React, { useState, useMemo } from 'react';
import {
  Play,
  Send,
  Eye,
  MessageSquareWarning,
  RotateCcw,
  CheckCircle2,
  Calendar,
  User,
  GitBranch,
  ShieldCheck,
} from 'lucide-react';
import { apiJson } from '@/lib/api';
import { showGlobalToast } from '@/components/Header';
import { TaskRecord, formatDateShort, getPriorityBadge } from './types';

interface MyTasksWorkflowViewProps {
  tasks: TaskRecord[];
  loading: boolean;
  onOpenTask: (taskId: number) => void;
  onRefresh: () => void;
}

const MY_STATUS_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'TO DO', label: 'To Do' },
  { key: 'IN PROGRESS', label: 'In Progress' },
  { key: 'CHANGES REQUESTED', label: 'Changes Requested' },
  { key: 'IN REVIEW', label: 'In Review' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'COMPLETED', label: 'Completed' },
];

function statusStyle(status: string) {
  const s = String(status || '').toUpperCase();
  if (s === 'COMPLETED') return 'bg-emerald-50 text-[#16A58A] border-emerald-200';
  if (s === 'IN REVIEW' || s === 'UNDER REVIEW') return 'bg-amber-50 text-[#B47814] border-amber-200';
  if (s === 'CHANGES REQUESTED' || s === 'REJECTED') return 'bg-rose-50 text-[#DC4545] border-rose-200';
  if (s === 'IN PROGRESS') return 'bg-purple-50 text-[#7157DB] border-purple-200';
  return 'bg-blue-50 text-blue-700 border-blue-200';
}

export default function MyTasksWorkflowView({
  tasks,
  loading,
  onOpenTask,
  onRefresh,
}: MyTasksWorkflowViewProps) {
  const [filter, setFilter] = useState('ALL');
  const [busyId, setBusyId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return tasks;
    return tasks.filter((t) => {
      const s = String(t.status || '').toUpperCase();
      if (filter === 'TO DO') return s === 'TO DO' || s === 'OPEN';
      if (filter === 'IN REVIEW') return s === 'IN REVIEW' || s === 'UNDER REVIEW';
      return s === filter;
    });
  }, [tasks, filter]);

  const countFor = (key: string) => {
    if (key === 'ALL') return tasks.length;
    return tasks.filter((t) => {
      const s = String(t.status || '').toUpperCase();
      if (key === 'TO DO') return s === 'TO DO' || s === 'OPEN';
      if (key === 'IN REVIEW') return s === 'IN REVIEW' || s === 'UNDER REVIEW';
      return s === key;
    }).length;
  };

  const runTransition = async (task: TaskRecord, action: string, label: string) => {
    setBusyId(task.id);
    try {
      await apiJson(`/api/tasks/${task.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          expected_version: task.version,
        }),
      });
      showGlobalToast('Status Updated', `${task.task_code}: ${label}`, 'success');
      onRefresh();
    } catch (err: any) {
      showGlobalToast('Action Blocked', err.message || 'Unable to transition task', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Status filter pills */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-2 flex flex-wrap items-center gap-1.5 shadow-2xs">
        {MY_STATUS_FILTERS.map((f) => {
          const active = filter === f.key;
          const cnt = countFor(f.key);
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 ${
                active
                  ? 'bg-[#2E1A47] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>{f.label}</span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {cnt}
              </span>
            </button>
          );
        })}
      </div>

      {/* Task cards */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 py-14 text-center text-xs text-slate-400">
          Loading your assigned tasks...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-200 py-14 text-center space-y-1">
          <CheckCircle2 className="w-7 h-7 text-slate-300 mx-auto" />
          <p className="text-xs font-semibold text-slate-600">No tasks in this status</p>
          <p className="text-[11px] text-slate-400">
            Tasks assigned to you will appear here with permitted workflow actions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
          {filtered.map((task) => {
            const st = String(task.status || '').toUpperCase();
            const pBadge = getPriorityBadge(task.priority);
            const subTotal = Number(task.subtask_count || 0);
            const subDone = Number(task.subtask_completed_count || 0);
            const clTotal = Array.isArray(task.checklist) ? task.checklist.length : 0;
            const clDone = Array.isArray(task.checklist)
              ? task.checklist.filter((c) => c.done).length
              : 0;
            const isBusy = busyId === task.id;

            return (
              <div
                key={task.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs hover:border-[#7157DB]/40 transition-colors flex flex-col gap-3"
              >
                {/* Top row: code + status + priority (read-only) */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#7157DB] bg-purple-50 px-1.5 py-0.5 rounded">
                        {task.task_code}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 truncate">
                        {task.project_name || 'Internal'}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#101526] mt-1 leading-snug">
                      {task.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusStyle(st)}`}>
                      {st}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${pBadge.bg} ${pBadge.text}`}>
                      {task.priority}
                    </span>
                  </div>
                </div>

                {/* Read-only metadata */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600 bg-slate-50/70 rounded-xl p-2.5 border border-slate-100">
                  <div className="flex items-center gap-1.5 truncate">
                    <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">Due: {formatDateShort(task.due_date)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <User className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">By: {task.created_by_name || 'Admin'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <ShieldCheck className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">Rev: {task.reviewer_name || 'Manager'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <GitBranch className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">
                      Sub: {subDone}/{subTotal} · Chk: {clDone}/{clTotal}
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="flex items-center gap-2.5">
                  <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#7157DB] to-[#36C8AE] transition-all"
                      style={{ width: `${task.progress ?? 0}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-[#101526] tabular-nums">
                    {task.progress ?? 0}%
                  </span>
                </div>

                {/* Latest Review Comment / Rejection callout */}
                {task.rejection_reason && st === 'REJECTED' && (
                  <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] text-[#B83232] space-y-0.5">
                    <div className="font-bold">
                      Rejected by {task.rejected_by_name || task.reviewer_name || 'Reviewer'}
                      {task.rejected_at ? ` · ${formatDateShort(task.rejected_at)}` : ''}
                    </div>
                    <div>{task.rejection_reason}</div>
                  </div>
                )}
                {task.latest_review_comment && st === 'CHANGES REQUESTED' && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-[11px] text-[#B83232] flex items-start gap-2">
                    <MessageSquareWarning className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#DC4545]" />
                    <div className="min-w-0">
                      <span className="font-bold">Changes Requested: </span>
                      <span>{task.latest_review_comment}</span>
                    </div>
                  </div>
                )}

                {/* Workflow Action Buttons (strictly read-only config for employees) */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  {(st === 'TO DO' || st === 'OPEN') && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenTask(task.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Details
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runTransition(task, 'start_task', 'Started')}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#7157DB] hover:bg-[#5E44C7] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5" /> Start Task
                      </button>
                    </>
                  )}

                  {st === 'IN PROGRESS' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenTask(task.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        <Eye className="w-3.5 h-3.5" /> Continue Work
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runTransition(task, 'submit_for_review', 'Submitted for Review')}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#16A58A] hover:bg-[#128973] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" /> Submit for Review
                      </button>
                    </>
                  )}

                  {st === 'CHANGES REQUESTED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenTask(task.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-[#DC4545]"
                      >
                        <MessageSquareWarning className="w-3.5 h-3.5" /> View Feedback
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runTransition(task, 'resume_work', 'Resumed Work')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#7157DB]/30 bg-purple-50 hover:bg-purple-100 text-xs font-semibold text-[#7157DB] disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Continue Work
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runTransition(task, 'resubmit', 'Resubmitted for Review')}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#16A58A] hover:bg-[#128973] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" /> Resubmit
                      </button>
                    </>
                  )}

                  {(st === 'IN REVIEW' || st === 'UNDER REVIEW') && (
                    <button
                      type="button"
                      onClick={() => onOpenTask(task.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-[#B47814]"
                    >
                      <Eye className="w-3.5 h-3.5" /> View Submission
                    </button>
                  )}

                  {(st === 'COMPLETED' || st === 'REJECTED') && (
                    <button
                      type="button"
                      onClick={() => onOpenTask(task.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                    >
                      <Eye className="w-3.5 h-3.5" /> View Details
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
