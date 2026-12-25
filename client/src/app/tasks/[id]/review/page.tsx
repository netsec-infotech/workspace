'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  CheckCircle2,
  MessageSquareWarning,
  XCircle,
  ShieldCheck,
  FileText,
  Users,
  Calendar,
  Layers,
  ListChecks,
  Clock,
  Paperclip,
  Download,
  RotateCcw,
  Lock,
} from 'lucide-react';
import { apiJson, downloadWithAuth } from '@/lib/api';
import { TaskRecord, formatDateShort, getPriorityBadge } from '@/components/tasks/types';

export default function TaskReviewPage() {
  const params = useParams();
  const router = useRouter();
  const taskId = String(params?.id || '');

  const [task, setTask] = useState<TaskRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Independent text boxes for all three review decisions
  const [approveNote, setApproveNote] = useState('');
  const [changesComment, setChangesComment] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [submissionSummary, setSubmissionSummary] = useState('');
  const [reviewCommentText, setReviewCommentText] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const toggleChecklistItem = async (targetTaskId: number, itemId: number, nextDone: boolean) => {
    try {
      await apiJson(`/api/tasks/${targetTaskId}/checklist-items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_completed: nextDone }),
      });
      await loadTask();
    } catch (err: any) {
      showGlobalToast('Blocked', err.message || 'Could not update checklist item.', 'error');
    }
  };

  const handleEmployeeAction = async (action: 'start_task' | 'submit_for_review' | 'resume_work' | 'resubmit') => {
    if (!task || busyAction) return;
    setBusyAction(action);
    try {
      await apiJson(`/api/tasks/${task.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          submission_summary: (action === 'submit_for_review' || action === 'resubmit') ? submissionSummary.trim() : undefined,
          comment: (action === 'submit_for_review' || action === 'resubmit') ? (submissionSummary.trim() || undefined) : undefined,
          expected_version: task.version,
        }),
      });
      setSubmissionSummary('');
      await loadTask();
      showGlobalToast('Updated', `${task.task_code} status updated successfully.`, 'success');
    } catch (err: any) {
      showGlobalToast('Action Failed', err.message || 'Could not update task status.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePostReviewComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !reviewCommentText.trim()) return;
    setBusyAction('review_comment');
    try {
      await apiJson(`/api/tasks/${task.id}/review-comments`, {
        method: 'POST',
        body: JSON.stringify({ comment: reviewCommentText.trim() }),
      });
      setReviewCommentText('');
      await loadTask();
      showGlobalToast('Comment Sent', 'Added to review history.', 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to send comment.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const loadTask = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    try {
      const data = await apiJson<TaskRecord>(`/api/tasks/${taskId}`);
      setTask(data);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Failed to load task for review.');
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    loadTask();
  }, [loadTask]);

  const executeDecision = async (action: 'approve' | 'request_changes' | 'reject' | 'reopen_rejected') => {
    if (!task || busyAction) return;

    let comment = '';
    let confirmMsg = '';
    if (action === 'approve') {
      comment = approveNote.trim();
      confirmMsg = `Approve "${task.task_code}: ${task.title}" and mark it Completed?`;
    } else if (action === 'request_changes') {
      comment = changesComment.trim();
      if (!comment) {
        return showGlobalToast('Validation', 'Please enter requested changes before submitting.', 'warning');
      }
      confirmMsg = `Send "${task.task_code}" back to the assigned employee with these requested changes?`;
    } else if (action === 'reject') {
      comment = rejectReason.trim();
      if (!comment) {
        return showGlobalToast('Validation', 'A mandatory rejection reason is required.', 'warning');
      }
      confirmMsg = `Reject "${task.task_code}"? The assigned employee will be notified with your reason.`;
    } else if (action === 'reopen_rejected') {
      comment = reopenReason.trim();
      if (!comment) {
        return showGlobalToast('Validation', 'Please provide a reason for reopening this rejected task.', 'warning');
      }
      confirmMsg = `Reopen rejected task "${task.task_code}" and move it back to In Progress?`;
    }

    if (!window.confirm(confirmMsg)) return;

    setBusyAction(action);
    try {
      await apiJson(`/api/tasks/${task.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          comment: comment || undefined,
          expected_version: task.version,
        }),
      });
      setApproveNote('');
      setChangesComment('');
      setRejectReason('');
      setReopenReason('');
      await loadTask();

      const labelMap: Record<string, string> = {
        approve: 'Task Approved & Completed',
        request_changes: 'Changes Requested',
        reject: 'Task Rejected',
        reopen_rejected: 'Task Reopened',
      };
      showGlobalToast(labelMap[action], `${task.task_code} updated and recorded in review history.`, 'success');
    } catch (err: any) {
      showGlobalToast('Action Failed', err.message || 'Could not process review decision.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const pBadge = getPriorityBadge(task?.priority || 'NORMAL');
  const perms = task?.permissions;
  const st = String(task?.status || '').toUpperCase();
  const canReviewNow = Boolean(perms?.can_approve || perms?.can_request_changes || perms?.can_reject);

  return (
    <>
      <Header
        title="Task Approval & Review"
        subtitle="Review employee submission, inspect progress, and record your decision"
      />

      <main className="p-4 sm:p-5 lg:p-6 w-full space-y-4 text-xs pb-12">
        {/* Top Breadcrumb Bar (Matches Assign Task page layout) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/tasks?view=review"
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
              aria-label="Back to Review Queue"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-400">
                <Link href="/tasks" className="hover:text-[#7157DB]">Tasks</Link>
                <span>/</span>
                <Link href="/tasks?view=review" className="hover:text-[#7157DB]">Review Queue</Link>
                <span>/</span>
                <span className="text-[#101526]">{task?.task_code || `#${taskId}`}</span>
              </div>
              <h1 className="text-lg font-bold text-[#101526] leading-tight">
                {task ? `${task.task_code} — ${task.title}` : 'Task Approval & Review'}
              </h1>
            </div>
          </div>

          {task && (
            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${pBadge.bg} ${pBadge.text}`}>
                {task.priority}
              </span>
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#2E1A47] text-white">
                {st}
              </span>
              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-500">Auto Progress</span>
                <div className="w-20 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7157DB] to-[#36C8AE]"
                    style={{ width: `${task.progress ?? 0}%` }}
                  />
                </div>
                <span className="text-[11px] font-bold text-[#101526] tabular-nums">{task.progress ?? 0}%</span>
              </div>
            </div>
          )}
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-16 text-center text-sm text-slate-400">
            Loading task submission details...
          </div>
        ) : error || !task ? (
          <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center text-xs text-[#DC4545] space-y-3">
            <p>{error || 'Task not found.'}</p>
            <button
              type="button"
              onClick={() => router.push('/tasks?view=review')}
              className="px-4 py-2 rounded-xl bg-[#2E1A47] text-white font-semibold"
            >
              Back to Review Queue
            </button>
          </div>
        ) : (
          <>
            {/* SECTION 1: TASK INFORMATION (Read-Only) */}
            <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#2E1A47] text-white flex items-center justify-center">
                  <FileText className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#101526]">Task Information</h2>
                  <p className="text-[11px] text-slate-500">Submitted task details, schedule, and assignments</p>
                </div>
              </div>

              <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-3">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-400 mb-1">Description</div>
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 text-slate-700 leading-relaxed min-h-[96px]">
                      {task.description ? (
                        <div dangerouslySetInnerHTML={{ __html: task.description }} />
                      ) : (
                        <span className="text-slate-400 italic">No description provided.</span>
                      )}
                    </div>
                  </div>

                  {task.submission_summary && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-1">
                      <div className="text-[11px] font-bold text-[#16A58A]">
                        Employee Submission Summary
                        {task.submitted_by_name ? ` — ${task.submitted_by_name}` : ''}
                        {task.submitted_at ? ` · ${new Date(task.submitted_at).toLocaleString()}` : ''}
                      </div>
                      <p className="text-slate-800 whitespace-pre-wrap">{task.submission_summary}</p>
                    </div>
                  )}

                  {Array.isArray(task.submission_attachments) && task.submission_attachments.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-500">Submission Attachments</div>
                      <div className="flex flex-wrap gap-2">
                        {task.submission_attachments.map((att: any, idx: number) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => downloadWithAuth(`/api/files/${att.id}/download`, att.name || 'attachment')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[#2563EB] hover:bg-blue-50 font-semibold"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span>{att.name || `Attachment ${idx + 1}`}</span>
                            <Download className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 grid grid-cols-2 gap-3 content-start">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="text-[10px] font-semibold text-slate-400">Project</div>
                    <div className="font-bold text-[#101526] mt-0.5 truncate">{task.project_name || 'Internal'}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="text-[10px] font-semibold text-slate-400">Department / Type</div>
                    <div className="font-bold text-[#101526] mt-0.5 truncate">{task.department || '—'} · {task.task_type || 'General'}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400"><Users className="w-3 h-3" /> Assigned To</div>
                    <div className="font-bold text-[#101526] mt-0.5 truncate">
                      {Array.isArray(task.assignees) && task.assignees.length > 0
                        ? task.assignees.map((a) => a.name).join(', ')
                        : (task.assignee_name || 'Unassigned')}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400"><ShieldCheck className="w-3 h-3" /> Reviewer</div>
                    <div className="font-bold text-[#101526] mt-0.5 truncate">{task.reviewer_name || 'Admin / Manager'}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400"><Calendar className="w-3 h-3" /> Start Date</div>
                    <div className="font-bold text-[#101526] mt-0.5">{formatDateShort(task.start_date)}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400"><Calendar className="w-3 h-3" /> Due Date</div>
                    <div className="font-bold text-[#101526] mt-0.5">{formatDateShort(task.due_date)}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400"><Clock className="w-3 h-3" /> Est. Hours</div>
                    <div className="font-bold text-[#101526] mt-0.5">{Number(task.estimated_hours || 0)}h</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400"><Clock className="w-3 h-3" /> Actual Hours</div>
                    <div className="font-bold text-[#7157DB] mt-0.5">{Number(task.actual_hours || 0)}h</div>
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 2: SUBTASKS & CHECKLISTS */}
            <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#16A58A] text-white flex items-center justify-center">
                  <Layers className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#101526]">Subtasks &amp; Checklists Progress</h2>
                  <p className="text-[11px] text-slate-500">
                    {task.subtasks?.length || 0} subtask(s) · {task.checklists?.length || 0} checklist(s)
                  </p>
                </div>
              </div>

              <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-2.5">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#7157DB]" /> Subtasks
                  </div>
                  {(task.subtasks || []).length === 0 ? (
                    <p className="text-slate-400 text-xs">No subtasks attached to this task.</p>
                  ) : (
                    (task.subtasks || []).map((sub) => (
                      <div key={sub.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-[#101526] truncate">{sub.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {sub.assignee_name || 'Unassigned'} · {sub.status}
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#7157DB] tabular-nums shrink-0">{sub.progress ?? 0}%</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <ListChecks className="w-3.5 h-3.5 text-[#16A58A]" /> Checklists
                  </div>
                  {(task.checklists || []).length === 0 ? (
                    <p className="text-slate-400 text-xs">No structured checklists attached to this task.</p>
                  ) : (
                    (task.checklists || []).map((cl) => (
                      <div key={cl.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                        <div className="flex items-center justify-between font-bold text-[#101526]">
                          <span>{cl.title}</span>
                          <span className="text-[11px] text-[#7157DB]">{cl.completed_items ?? 0}/{cl.total_items ?? cl.items.length} ({cl.progress ?? 0}%)</span>
                        </div>
                        <div className="space-y-1.5">
                          {cl.items.map((it) => (
                            <label key={it.id} className="flex items-center justify-between gap-2 text-[11px] cursor-pointer py-0.5">
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={it.is_completed}
                                  disabled={Boolean(perms?.is_locked_for_employee)}
                                  onChange={() => toggleChecklistItem(task.id, it.id, !it.is_completed)}
                                  className="rounded border-slate-300 accent-[#16A58A] shrink-0"
                                />
                                <span className={it.is_completed ? 'line-through text-slate-400 truncate' : 'text-slate-700 truncate'}>
                                  {it.title}
                                </span>
                              </span>
                              <span className="text-slate-400 shrink-0">{it.assignee_name || '—'}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>

            {/* SECTION 2B: EMPLOYEE SUBMISSION & WORKFLOW CONTROLS (shown when assignee can act) */}
            {(perms?.can_start || perms?.can_submit || perms?.can_resume || perms?.can_resubmit) && (
              <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#7157DB] text-white flex items-center justify-center">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#101526]">My Work &amp; Submission</h2>
                    <p className="text-[11px] text-slate-500">Update your execution status and submit work for review</p>
                  </div>
                </div>
                <div className="p-5 space-y-3">
                  {(perms?.can_submit || perms?.can_resubmit) && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Completion Summary / Submission Notes <span className="text-slate-400 font-normal">(optional)</span>
                      </label>
                      <textarea
                        rows={3}
                        value={submissionSummary}
                        onChange={(e) => setSubmissionSummary(e.target.value)}
                        placeholder="Summarize the work you completed before submitting for review..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#16A58A] focus:outline-none text-xs"
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {perms?.can_start && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleEmployeeAction('start_task')}
                        className="px-4 py-2 rounded-xl bg-[#7157DB] hover:bg-[#5E44C7] text-white text-xs font-bold disabled:opacity-50"
                      >
                        Start Task
                      </button>
                    )}
                    {perms?.can_resume && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleEmployeeAction('resume_work')}
                        className="px-4 py-2 rounded-xl border border-[#7157DB]/30 bg-purple-50 hover:bg-purple-100 text-[#7157DB] text-xs font-bold disabled:opacity-50"
                      >
                        Continue Work
                      </button>
                    )}
                    {perms?.can_submit && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleEmployeeAction('submit_for_review')}
                        className="px-4 py-2 rounded-xl bg-[#16A58A] hover:bg-[#128973] text-white text-xs font-bold disabled:opacity-50"
                      >
                        Submit for Review
                      </button>
                    )}
                    {perms?.can_resubmit && (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleEmployeeAction('resubmit')}
                        className="px-4 py-2 rounded-xl bg-[#16A58A] hover:bg-[#128973] text-white text-xs font-bold disabled:opacity-50"
                      >
                        Resubmit for Review
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* SECTION 3: INDEPENDENT REVIEW DECISIONS (Approve / Request Changes / Reject) */}
            <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#7157DB] text-white flex items-center justify-center">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#101526]">Review Decision</h2>
                    <p className="text-[11px] text-slate-500">
                      Each action has its own independent form, validation, confirmation, and audit entry
                    </p>
                  </div>
                </div>
                {!canReviewNow && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                    <Lock className="w-3 h-3" /> Read-only ({st})
                  </span>
                )}
              </div>

              <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* A. APPROVE TASK */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#16A58A]">
                      <CheckCircle2 className="w-4 h-4" /> Approve Task
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Approves the submitted work, marks the task Completed, records your approval timestamp, and notifies the assignee.
                    </p>
                    <label className="block text-[11px] font-semibold text-slate-700 pt-1">
                      Approval Note <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <textarea
                      rows={4}
                      disabled={!perms?.can_approve || Boolean(busyAction)}
                      value={approveNote}
                      onChange={(e) => setApproveNote(e.target.value)}
                      placeholder="Optional note confirming approval..."
                      className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs focus:outline-none focus:border-[#16A58A] disabled:opacity-60"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!perms?.can_approve || Boolean(busyAction)}
                    onClick={() => executeDecision('approve')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#16A58A] hover:bg-[#128973] text-white text-xs font-bold shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {busyAction === 'approve' ? 'Approving...' : 'Approve Task'}
                  </button>
                </div>

                {/* B. REQUEST CHANGES (Mandatory dedicated textarea) */}
                <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#B47814]">
                      <MessageSquareWarning className="w-4 h-4" /> Request Changes
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Sends the task back to the assigned employee with your required corrections and keeps all prior history.
                    </p>
                    <label className="block text-[11px] font-semibold text-slate-700 pt-1">
                      Requested Changes <span className="text-[#DC4545]">*</span>
                    </label>
                    <textarea
                      rows={4}
                      disabled={!perms?.can_request_changes || Boolean(busyAction)}
                      value={changesComment}
                      onChange={(e) => setChangesComment(e.target.value)}
                      placeholder="Describe the specific changes or corrections required..."
                      className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs focus:outline-none focus:border-[#E9A23B] disabled:opacity-60"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!perms?.can_request_changes || !changesComment.trim() || Boolean(busyAction)}
                    onClick={() => executeDecision('request_changes')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E9A23B] hover:bg-[#cf8c26] text-white text-xs font-bold shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <MessageSquareWarning className="w-4 h-4" />
                    {busyAction === 'request_changes' ? 'Sending...' : 'Request Changes'}
                  </button>
                </div>

                {/* C. REJECT TASK (Separate mandatory dedicated textarea) */}
                <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#DC4545]">
                      <XCircle className="w-4 h-4" /> Reject Task
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Changes the task status to Rejected with a mandatory explanation and notifies the assigned employee.
                    </p>
                    <label className="block text-[11px] font-semibold text-slate-700 pt-1">
                      Reason for Rejection <span className="text-[#DC4545]">*</span>
                    </label>
                    <textarea
                      rows={4}
                      disabled={!perms?.can_reject || Boolean(busyAction)}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Explain clearly why this task is rejected..."
                      className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-white text-xs focus:outline-none focus:border-[#DC4545] disabled:opacity-60"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!perms?.can_reject || !rejectReason.trim() || Boolean(busyAction)}
                    onClick={() => executeDecision('reject')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#DC4545] hover:bg-[#b83232] text-white text-xs font-bold shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <XCircle className="w-4 h-4" />
                    {busyAction === 'reject' ? 'Rejecting...' : 'Reject Task'}
                  </button>
                </div>
              </div>

              {/* Optional Authorized Reopen control when status is REJECTED */}
              {perms?.can_reopen_rejected && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <input
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Reason for reopening this rejected task..."
                    className="flex-1 px-3.5 py-2 rounded-xl border border-purple-200 bg-purple-50/40 text-xs focus:outline-none focus:border-[#7157DB]"
                  />
                  <button
                    type="button"
                    disabled={!reopenReason.trim() || Boolean(busyAction)}
                    onClick={() => executeDecision('reopen_rejected')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#7157DB] hover:bg-[#5E44C7] text-white text-xs font-bold disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reopen Rejected Task
                  </button>
                </div>
              )}
            </section>

            {/* SECTION 4: CHRONOLOGICAL REVIEW HISTORY */}
            <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70">
                <h2 className="text-sm font-bold text-[#101526]">
                  Complete Review History ({task.review_history?.length || 0})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Immutable log of submissions, feedback, requested changes, rejections, and approvals
                </p>
              </div>
              <div className="p-5 space-y-3">
                <form onSubmit={handlePostReviewComment} className="p-3.5 rounded-xl border border-purple-200 bg-purple-50/40 space-y-2">
                  <label className="block text-xs font-bold text-[#2E1A47]">Add Review Comment / Reply</label>
                  <textarea
                    rows={2}
                    value={reviewCommentText}
                    onChange={(e) => setReviewCommentText(e.target.value)}
                    placeholder="Write a review comment or reply to feedback..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#7157DB]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busyAction === 'review_comment' || !reviewCommentText.trim()}
                      className="px-3.5 py-1.5 rounded-lg bg-[#7157DB] hover:bg-[#5E44C7] text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {busyAction === 'review_comment' ? 'Sending...' : 'Send Comment'}
                    </button>
                  </div>
                </form>

                {(task.review_history || []).length === 0 ? (
                  <p className="text-slate-400 text-xs">No review history recorded yet.</p>
                ) : (
                  (task.review_history || []).map((rh) => (
                    <div key={rh.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#101526]">
                          {rh.actor_name} <span className="font-normal text-slate-500">({rh.actor_role || 'User'})</span>
                        </span>
                        <span className="text-[10px] text-slate-400">{new Date(rh.created_at).toLocaleString()}</span>
                      </div>
                      <div className="text-[11px] font-semibold text-[#7157DB]">
                        {String(rh.action).replace(/_/g, ' ').toUpperCase()} · {rh.previous_status} → {rh.new_status}
                        {rh.round_number ? ` · Round ${rh.round_number}` : ''}
                      </div>
                      {rh.comment && (
                        <p className="text-slate-700 bg-white border border-slate-100 rounded-lg px-3 py-2 mt-1 whitespace-pre-wrap">
                          {rh.comment}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
