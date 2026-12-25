'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Eye,
  MessageSquareWarning,
  Clock,
  RefreshCw,
  X,
  ShieldCheck,
} from 'lucide-react';
import { apiJson } from '@/lib/api';
import { showGlobalToast } from '@/components/Header';
import { TaskRecord, formatDateShort, getPriorityBadge } from './types';

type ReviewTab = 'pending_review' | 'changes_requested' | 'rejected' | 'approved' | 'completed';

const REVIEW_TABS: Array<{ id: ReviewTab; label: string }> = [
  { id: 'pending_review', label: 'Pending Review' },
  { id: 'changes_requested', label: 'Changes Requested' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'approved', label: 'Approved' },
  { id: 'completed', label: 'Completed' },
];

interface ReviewDashboardProps {
  onOpenTask: (taskId: number) => void;
  onRefreshParent: () => void;
}

export default function ReviewDashboard({ onOpenTask, onRefreshParent }: ReviewDashboardProps) {
  const [tab, setTab] = useState<ReviewTab>('pending_review');
  const [rows, setRows] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Request Changes / Reject modal state
  const [feedbackTask, setFeedbackTask] = useState<TaskRecord | null>(null);
  const [feedbackMode, setFeedbackMode] = useState<'request_changes' | 'reject'>('request_changes');
  const [feedbackComment, setFeedbackComment] = useState('');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiJson<TaskRecord[]>(`/api/tasks/review-queue?tab=${tab}`);
      setRows(Array.isArray(data) ? data : []);
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to load review queue', 'error');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleApprove = async (task: TaskRecord) => {
    setBusyId(task.id);
    try {
      await apiJson(`/api/tasks/${task.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({
          action: 'approve',
          expected_version: task.version,
        }),
      });
      showGlobalToast('Approved', `${task.task_code} marked as Completed.`, 'success');
      loadQueue();
      onRefreshParent();
    } catch (err: any) {
      showGlobalToast('Approval Error', err.message || 'Failed to approve task', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackTask) return;
    if (!feedbackComment.trim()) {
      return showGlobalToast('Validation', 'Please enter feedback explaining the required changes.', 'warning');
    }
    setBusyId(feedbackTask.id);
    try {
      await apiJson(`/api/tasks/${feedbackTask.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({
          action: feedbackMode,
          comment: feedbackComment.trim(),
          expected_version: feedbackTask.version,
        }),
      });
      showGlobalToast(
        feedbackMode === 'reject' ? 'Task Rejected' : 'Changes Requested',
        feedbackMode === 'reject'
          ? `${feedbackTask.task_code} marked as Rejected.`
          : `${feedbackTask.task_code} returned to employee.`,
        'info'
      );
      setFeedbackTask(null);
      setFeedbackComment('');
      loadQueue();
      onRefreshParent();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to request changes', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
      {/* Header & Tabs */}
      <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#2E1A47] text-white flex items-center justify-center">
            <ShieldCheck className="w-4 h-4 text-[#36C8AE]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#101526]">Review &amp; Approval Queue</h2>
            <p className="text-[11px] text-slate-500">
              Review submitted employee work, request corrections, or approve completion
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
            {REVIEW_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  tab === t.id
                    ? 'bg-white text-[#101526] shadow-2xs border border-slate-200/70'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={loadQueue}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
            title="Refresh queue"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading review queue...</div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center space-y-1.5">
            <Clock className="w-6 h-6 text-slate-300 mx-auto" />
            <div className="text-xs font-semibold text-slate-600">
              No tasks in {REVIEW_TABS.find((t) => t.id === tab)?.label}
            </div>
            <p className="text-[11px] text-slate-400">
              Tasks submitted for review by assigned employees will appear here.
            </p>
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="px-4 py-2.5">Task Title</th>
                <th className="px-4 py-2.5">Project</th>
                <th className="px-4 py-2.5">Assigned Employee</th>
                <th className="px-4 py-2.5">Submitted</th>
                <th className="px-4 py-2.5">Priority</th>
                <th className="px-4 py-2.5">Progress</th>
                <th className="px-4 py-2.5">Reviewer</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((task) => {
                const pBadge = getPriorityBadge(task.priority);
                const isPending = tab === 'pending_review';
                return (
                  <tr key={task.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3">
                      <Link
                        href={`/tasks/${task.id}/review`}
                        className="text-left group block"
                      >
                        <div className="font-mono text-[10px] font-bold text-[#7157DB]">
                          {task.task_code}
                        </div>
                        <div className="font-semibold text-[#101526] group-hover:text-[#7157DB] max-w-[240px] truncate">
                          {task.title}
                        </div>
                      </Link>
                      {task.latest_review_comment && tab === 'changes_requested' && (
                        <div className="mt-1 text-[10px] text-[#DC4545] max-w-[240px] truncate">
                          Feedback: {task.latest_review_comment}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{task.project_name || 'Internal'}</td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {task.assignee_name || 'Unassigned'}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDateShort(task.submitted_at || task.updated_at)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${pBadge.bg} ${pBadge.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${pBadge.dot}`} />
                        {task.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 min-w-[90px]">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#7157DB] to-[#36C8AE]"
                            style={{ width: `${task.progress ?? 0}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-bold text-slate-700 tabular-nums">
                          {task.progress ?? 0}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{task.reviewer_name || 'Admin / Manager'}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/tasks/${task.id}/review`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2E1A47] hover:bg-[#3f2561] text-[11px] font-semibold text-white transition-colors"
                        >
                          <Eye className="w-3 h-3" /> {isPending ? 'Open Review Page' : 'View Review'}
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Request Changes Modal */}
      {feedbackTask && (
        <div className="fixed inset-0 z-[130] bg-[#101526]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRequestChanges}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-bold text-[#101526]">
                  {feedbackMode === 'reject' ? 'Reject Task' : 'Request Changes'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {feedbackTask.task_code} · {feedbackTask.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackTask(null)}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Required Feedback <span className="text-[#DC4545]">*</span>
              </label>
              <textarea
                required
                autoFocus
                rows={4}
                value={feedbackComment}
                onChange={(e) => setFeedbackComment(e.target.value)}
                placeholder="Explain clearly what corrections or updates are needed before approval..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#DC4545] focus:outline-none text-xs"
              />
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedbackTask(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === feedbackTask.id}
                className="px-4 py-2 rounded-xl bg-[#DC4545] hover:bg-[#B83232] text-white text-xs font-semibold disabled:opacity-50"
              >
                {busyId === feedbackTask.id
                  ? 'Sending...'
                  : feedbackMode === 'reject'
                    ? 'Confirm Reject'
                    : 'Send Changes Requested'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
