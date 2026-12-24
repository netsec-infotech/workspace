'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  Circle,
  Clock,
  MessageSquare,
  Activity,
  Copy,
  Archive,
  Trash2,
  Plus,
  Send,
  Calendar,
  ListChecks,
  GitBranch,
  Repeat,
  ShieldCheck,
  Paperclip,
  Download,
  AtSign,
} from 'lucide-react';
import { apiFetch, apiJson, downloadWithAuth } from '@/lib/api';
import { showGlobalToast } from '@/components/Header';
import {
  ChecklistItem,
  PRIORITIES,
  TaskLabelConfig,
  TaskRecord,
  TaskStatusConfig,
  formatDateShort,
  getPriorityBadge,
  getStatusColor,
} from './types';

interface TaskDrawerProps {
  taskId: number | null;
  onClose: () => void;
  onUpdated: () => void;
  statuses: TaskStatusConfig[];
  labels: TaskLabelConfig[];
  projects: Array<{ id: number; title: string }>;
  members: Array<{ id: number; name: string }>;
}

export default function TaskDrawer({
  taskId,
  onClose,
  onUpdated,
  statuses,
  labels,
  projects,
  members,
}: TaskDrawerProps) {
  const [task, setTask] = useState<TaskRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'details' | 'comments' | 'time' | 'activity'>('details');

  const [newSubtask, setNewSubtask] = useState('');
  const [newCheck, setNewCheck] = useState('');
  const [newComment, setNewComment] = useState('');
  const [commentFiles, setCommentFiles] = useState<any[]>([]);
  const [uploadingComment, setUploadingComment] = useState(false);
  const [showMentionList, setShowMentionList] = useState(false);
  const [channels, setChannels] = useState<any[]>([]);
  const [notifyChannelId, setNotifyChannelId] = useState('');
  const [timeHours, setTimeHours] = useState('1');
  const [timeNote, setTimeNote] = useState('');

  useEffect(() => {
    apiJson('/api/chat/channels').then((r) => setChannels(Array.isArray(r) ? r : [])).catch(() => {});
  }, []);

  const loadTask = async (id: number) => {
    setLoading(true);
    try {
      const data = await apiJson<TaskRecord>(`/api/tasks/${id}`);
      setTask(data);
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to load task', 'error');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (taskId) {
      setTab('details');
      loadTask(taskId);
    } else {
      setTask(null);
    }
  }, [taskId]);

  if (!taskId) return null;

  const patchTask = async (patch: Record<string, any>, silent = false) => {
    if (!task) return;
    try {
      const updated = await apiJson<TaskRecord>(`/api/tasks/${task.id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      setTask((prev) => (prev ? { ...prev, ...updated } : updated));
      onUpdated();
      if (!silent) showGlobalToast('Saved', 'Task updated', 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Update failed', 'error');
    }
  };

  const handleAddSubtask = async () => {
    if (!task || !newSubtask.trim()) return;
    try {
      await apiJson(`/api/tasks/${task.id}/subtasks`, {
        method: 'POST',
        body: JSON.stringify({ title: newSubtask.trim() }),
      });
      setNewSubtask('');
      loadTask(task.id);
      onUpdated();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to add subtask', 'error');
    }
  };

  const handleToggleSubtask = async (sub: TaskRecord) => {
    const nextStatus = String(sub.status).toUpperCase() === 'COMPLETED' ? 'TO DO' : 'COMPLETED';
    await apiJson(`/api/tasks/${sub.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus, progress: nextStatus === 'COMPLETED' ? 100 : 0 }),
    });
    if (task) loadTask(task.id);
    onUpdated();
  };

  const handleAddCheck = async () => {
    if (!task || !newCheck.trim()) return;
    const next: ChecklistItem[] = [
      ...(task.checklist || []),
      { id: `${Date.now()}`, text: newCheck.trim(), done: false },
    ];
    setNewCheck('');
    await patchTask({ checklist: next }, true);
  };

  const handleToggleCheck = async (cid: string) => {
    if (!task) return;
    const next = (task.checklist || []).map((c) => (c.id === cid ? { ...c, done: !c.done } : c));
    await patchTask({ checklist: next }, true);
  };

  const handleDeleteCheck = async (cid: string) => {
    if (!task) return;
    const next = (task.checklist || []).filter((c) => c.id !== cid);
    await patchTask({ checklist: next }, true);
  };

  const handleCommentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !task) return;
    setUploadingComment(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('module', 'tasks');
      fd.append('entity_id', String(task.id));
      fd.append('category', 'Task Comment Attachment');
      const res = await apiFetch('/api/files', { method: 'POST', body: fd });
      if (!res.ok) throw new Error('Upload failed');
      const saved = await res.json();
      setCommentFiles((p) => [...p, { id: saved.id, name: saved.name, size: saved.size, mimeType: saved.mimeType }]);
      showGlobalToast('Attached', saved.name, 'success');
    } catch (err: any) {
      showGlobalToast('Upload Error', err.message, 'error');
    } finally {
      setUploadingComment(false);
      e.target.value = '';
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || (!newComment.trim() && commentFiles.length === 0)) return;
    try {
      const mentions = members.filter((m) => newComment.includes(`@${m.name}`)).map((m) => m.name);
      await apiJson(`/api/tasks/${task.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          comment: newComment.trim(),
          attachments: commentFiles,
          mentions,
        }),
      });
      if (notifyChannelId) {
        await apiJson(`/api/chat/channels/${notifyChannelId}/messages`, {
          method: 'POST',
          body: JSON.stringify({
            body: `[${task.task_code}] ${task.title}: ${newComment.trim()}`,
            file_id: commentFiles[0]?.id || null,
            file_name: commentFiles[0]?.name || null,
            file_size: commentFiles[0]?.size || null,
            file_mime: commentFiles[0]?.mimeType || null,
          }),
        }).catch(() => {});
      }
      setNewComment('');
      setCommentFiles([]);
      setShowMentionList(false);
      loadTask(task.id);
      onUpdated();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to post comment', 'error');
    }
  };

  const handleLogTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || Number(timeHours) <= 0) return;
    try {
      await apiJson(`/api/tasks/${task.id}/time-logs`, {
        method: 'POST',
        body: JSON.stringify({ hours: Number(timeHours), note: timeNote.trim() }),
      });
      setTimeNote('');
      loadTask(task.id);
      onUpdated();
      showGlobalToast('Time Logged', `${timeHours}h recorded`, 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to log time', 'error');
    }
  };

  const handleDuplicate = async () => {
    if (!task) return;
    try {
      await apiJson(`/api/tasks/${task.id}/duplicate`, { method: 'POST' });
      showGlobalToast('Duplicated', `Copied ${task.task_code}`, 'success');
      onUpdated();
      onClose();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to duplicate', 'error');
    }
  };

  const handleArchive = async () => {
    if (!task) return;
    await patchTask({ is_archived: true }, true);
    showGlobalToast('Archived', `${task.task_code} archived`, 'info');
    onClose();
  };

  const handleDelete = async () => {
    if (!task) return;
    if (!confirm(`Delete task ${task.task_code}? This cannot be undone.`)) return;
    try {
      await apiJson(`/api/tasks/${task.id}`, { method: 'DELETE' });
      showGlobalToast('Deleted', `${task.task_code} removed`, 'info');
      onUpdated();
      onClose();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to delete', 'error');
    }
  };

  const toggleLabel = (name: string) => {
    if (!task) return;
    const current = Array.isArray(task.labels) ? task.labels : [];
    const next = current.includes(name) ? current.filter((l) => l !== name) : [...current, name];
    patchTask({ labels: next }, true);
  };

  const pBadge = task ? getPriorityBadge(task.priority) : getPriorityBadge('NORMAL');
  const sColor = task ? getStatusColor(task.status, statuses) : '#64748B';

  return (
    <div className="fixed inset-0 z-[110] bg-[#101526]/55 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4 lg:p-6">
      <div className="w-full max-w-6xl bg-white h-full sm:h-[92vh] sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-[#101526] text-white">
              {task?.task_code || '...'}
            </span>
            {task?.recurrence_rule && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-[#7157DB]">
                <Repeat className="w-3 h-3" /> {task.recurrence_rule.frequency}
              </span>
            )}
            {task?.is_backlog && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                Backlog
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button onClick={handleDuplicate} title="Duplicate" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900">
              <Copy className="w-4 h-4" />
            </button>
            <button onClick={handleArchive} title="Archive" className="p-1.5 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-600">
              <Archive className="w-4 h-4" />
            </button>
            <button onClick={handleDelete} title="Delete" className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600">
              <Trash2 className="w-4 h-4" />
            </button>
            <button onClick={onClose} title="Close" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 ml-1">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {loading || !task ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
            Loading task details...
          </div>
        ) : (
          <>
            {/* Title + Quick Controls */}
            <div className="px-6 pt-5 pb-3 border-b border-slate-100 space-y-3">
              <input
                type="text"
                defaultValue={task.title}
                onBlur={(e) => {
                  const val = e.target.value.trim();
                  if (val && val !== task.title) patchTask({ title: val });
                }}
                className="w-full text-lg font-bold text-[#101526] bg-transparent border-b border-transparent focus:border-[#7157DB] focus:outline-none pb-0.5"
              />

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={String(task.status).toUpperCase()}
                  onChange={(e) => patchTask({ status: e.target.value })}
                  className="text-xs font-bold text-white px-3 py-1.5 rounded-lg cursor-pointer focus:outline-none"
                  style={{ backgroundColor: sColor }}
                >
                  {statuses.map((s) => (
                    <option key={s.status_key} value={s.status_key} className="bg-white text-slate-900">
                      {s.label}
                    </option>
                  ))}
                </select>

                <select
                  value={String(task.priority).toUpperCase()}
                  onChange={(e) => patchTask({ priority: e.target.value })}
                  className={`text-xs font-bold px-2.5 py-1.5 rounded-lg border cursor-pointer focus:outline-none ${pBadge.bg} ${pBadge.text}`}
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p} className="bg-white text-slate-900">{p}</option>
                  ))}
                </select>

                <select
                  value={task.approval_state || 'None'}
                  onChange={(e) => patchTask({ approval_state: e.target.value })}
                  className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 cursor-pointer"
                  title="Approval State"
                >
                  <option value="None">Approval: None</option>
                  <option value="Pending">Approval: Pending</option>
                  <option value="Approved">Approval: Approved</option>
                  <option value="Rejected">Approval: Rejected</option>
                </select>
              </div>

              {/* Sub-tabs */}
              <div className="flex items-center gap-5 pt-2 text-xs font-semibold">
                {[
                  { id: 'details', label: 'Details', icon: ListChecks },
                  { id: 'comments', label: `Comments (${task.comments?.length || 0})`, icon: MessageSquare },
                  { id: 'time', label: `Time (${Number(task.actual_hours || 0)}h)`, icon: Clock },
                  { id: 'activity', label: 'Activity', icon: Activity },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setTab(t.id as any)}
                      className={`pb-2 border-b-2 flex items-center gap-1.5 transition-colors ${
                        active ? 'border-[#7157DB] text-[#7157DB]' : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {tab === 'details' && (
                <>
                  {/* Meta grid */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 block mb-1">Project</label>
                      <select
                        value={task.project_id ? String(task.project_id) : ''}
                        onChange={(e) => {
                          const p = projects.find((x) => String(x.id) === e.target.value);
                          patchTask({ project_id: p ? p.id : null, project_name: p ? p.title : 'Internal' });
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 font-medium"
                      >
                        <option value="">Internal</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>{p.title}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 block mb-1">Assignee</label>
                      <select
                        value={task.assignee_id ? String(task.assignee_id) : ''}
                        onChange={(e) => {
                          const m = members.find((x) => String(x.id) === e.target.value);
                          patchTask({
                            assignee_id: m ? m.id : null,
                            assignee_name: m ? m.name : null,
                            assignees: m ? [{ id: m.id, name: m.name }] : [],
                          });
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 font-medium"
                      >
                        <option value="">Unassigned</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 block mb-1 flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> Start Date
                      </label>
                      <input
                        type="date"
                        value={task.start_date ? String(task.start_date).slice(0, 10) : ''}
                        onChange={(e) => patchTask({ start_date: e.target.value || null })}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 font-medium"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 block mb-1 flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> Due Date
                      </label>
                      <input
                        type="date"
                        value={task.due_date ? String(task.due_date).slice(0, 10) : ''}
                        onChange={(e) => patchTask({ due_date: e.target.value || null })}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 font-medium"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 block mb-1">Estimated Hours</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        defaultValue={Number(task.estimated_hours || 0)}
                        onBlur={(e) => patchTask({ estimated_hours: Number(e.target.value || 0) }, true)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 font-medium"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                        Progress: <span className="text-[#7157DB] font-bold">{task.progress}%</span>
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={task.progress}
                        onChange={(e) => setTask({ ...task, progress: Number(e.target.value) })}
                        onMouseUp={(e) => patchTask({ progress: Number((e.target as HTMLInputElement).value) }, true)}
                        onTouchEnd={(e) => patchTask({ progress: Number((e.target as HTMLInputElement).value) }, true)}
                        className="w-full accent-[#7157DB] mt-2"
                      />
                    </div>
                  </div>

                  {/* Description */}
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1">Description</label>
                    <textarea
                      rows={3}
                      defaultValue={task.description}
                      onBlur={(e) => {
                        if (e.target.value !== task.description) patchTask({ description: e.target.value }, true);
                      }}
                      placeholder="Add detailed notes, specs, or instructions..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#7157DB]"
                    />
                  </div>

                  {/* Labels */}
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">Labels</label>
                    <div className="flex flex-wrap gap-1.5">
                      {labels.map((lbl) => {
                        const active = (task.labels || []).includes(lbl.name);
                        return (
                          <button
                            key={lbl.id}
                            type="button"
                            onClick={() => toggleLabel(lbl.name)}
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-all ${
                              active ? 'text-white border-transparent' : 'bg-white text-slate-500 border-slate-200'
                            }`}
                            style={active ? { backgroundColor: lbl.color } : undefined}
                          >
                            {lbl.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Subtasks */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <h4 className="text-xs font-bold text-[#101526] flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-[#7157DB]" />
                      Subtasks ({task.subtasks?.length || 0})
                    </h4>
                    <div className="space-y-1.5">
                      {(task.subtasks || []).map((sub) => {
                        const done = String(sub.status).toUpperCase() === 'COMPLETED';
                        return (
                          <div key={sub.id} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                            <button onClick={() => handleToggleSubtask(sub)} className="shrink-0">
                              {done ? (
                                <CheckCircle2 className="w-4 h-4 text-[#16A58A]" />
                              ) : (
                                <Circle className="w-4 h-4 text-slate-300 hover:text-[#7157DB]" />
                              )}
                            </button>
                            <span className={`flex-1 ${done ? 'line-through text-slate-400' : 'text-slate-700 font-medium'}`}>
                              {sub.title}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">{sub.task_code}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newSubtask}
                        onChange={(e) => setNewSubtask(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddSubtask())}
                        placeholder="Add a subtask..."
                        className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#7157DB]"
                      />
                      <button
                        type="button"
                        onClick={handleAddSubtask}
                        className="px-3 py-1.5 rounded-lg bg-[#292052] text-white text-xs font-semibold hover:bg-[#191F35] flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                  </div>

                  {/* Checklist */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <h4 className="text-xs font-bold text-[#101526] flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#36C8AE]" />
                      Checklist ({(task.checklist || []).filter((c) => c.done).length}/{(task.checklist || []).length})
                    </h4>
                    <div className="space-y-1.5">
                      {(task.checklist || []).map((c) => (
                        <div key={c.id} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 text-xs group">
                          <input
                            type="checkbox"
                            checked={c.done}
                            onChange={() => handleToggleCheck(c.id)}
                            className="rounded border-slate-300 text-[#16A58A]"
                          />
                          <span className={`flex-1 ${c.done ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                            {c.text}
                          </span>
                          <button
                            onClick={() => handleDeleteCheck(c.id)}
                            className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-500"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newCheck}
                        onChange={(e) => setNewCheck(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddCheck())}
                        placeholder="Add checklist item..."
                        className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#7157DB]"
                      />
                      <button
                        type="button"
                        onClick={handleAddCheck}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </>
              )}

              {tab === 'comments' && (
                <div className="space-y-4">
                  <form onSubmit={handleAddComment} className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 relative">
                    <textarea
                      rows={2}
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="Write a follow-up update, attach images/files, or @mention a teammate..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#7157DB]"
                    />
                    {commentFiles.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {commentFiles.map((f, i) => (
                          <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold">
                            <Paperclip className="w-3 h-3" /> {f.name}
                            <button type="button" onClick={() => setCommentFiles((p) => p.filter((_, idx) => idx !== i))}><X className="w-2.5 h-2.5" /></button>
                          </span>
                        ))}
                      </div>
                    )}
                    {showMentionList && (
                      <div className="bg-white border border-slate-200 rounded-xl shadow-md p-1.5 flex flex-wrap gap-1">
                        {members.map((m) => (
                          <button type="button" key={m.id} onClick={() => { setNewComment((p) => `${p}@${m.name} `); setShowMentionList(false); }} className="px-2 py-1 rounded bg-purple-50 text-[#7157DB] text-[10px] font-bold hover:bg-purple-100">
                            @{m.name}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <label className="cursor-pointer px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold flex items-center gap-1">
                          <Paperclip className="w-3.5 h-3.5 text-slate-500" /> {uploadingComment ? 'Uploading...' : 'Attach'}
                          <input type="file" onChange={handleCommentFileUpload} className="hidden" />
                        </label>
                        <button type="button" onClick={() => setShowMentionList(!showMentionList)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold flex items-center gap-1">
                          <AtSign className="w-3.5 h-3.5 text-[#7157DB]" /> Mention
                        </button>
                        <select value={notifyChannelId} onChange={(e) => setNotifyChannelId(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium">
                          <option value="">Task only</option>
                          {channels.map((ch) => <option key={ch.id} value={ch.id}>Also post: #{ch.name}</option>)}
                        </select>
                      </div>
                      <button type="submit" className="px-4 py-1.5 rounded-xl bg-[#7157DB] text-white text-xs font-bold hover:bg-[#5e46c4] flex items-center gap-1">
                        <Send className="w-3.5 h-3.5" /> Post Update
                      </button>
                    </div>
                  </form>

                  <div className="space-y-3">
                    {(task.comments || []).length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-8">No comments yet. Start the discussion!</p>
                    ) : (
                      (task.comments || []).map((c: any) => (
                        <div key={c.id} className="p-3.5 rounded-xl bg-white border border-slate-200/80 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#101526]">{c.author_name}</span>
                            <span className="text-[10px] text-slate-400">{new Date(c.created_at).toLocaleString()}</span>
                          </div>
                          {c.comment && <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">{c.comment}</p>}
                          {Array.isArray(c.attachments) && c.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {c.attachments.map((att: any, idx: number) => (
                                <button key={idx} type="button" onClick={() => downloadWithAuth(`/api/files/${att.id}/download`, att.name || 'file')} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-50">
                                  <Download className="w-3 h-3" /> {att.name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {tab === 'time' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-[#F4F6FB] border border-slate-200/70">
                      <span className="text-[11px] font-semibold text-slate-500">Estimated</span>
                      <p className="text-lg font-bold text-[#101526]">{Number(task.estimated_hours || 0)}h</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200/70">
                      <span className="text-[11px] font-semibold text-[#7157DB]">Logged Actual</span>
                      <p className="text-lg font-bold text-[#292052]">{Number(task.actual_hours || 0)}h</p>
                    </div>
                  </div>

                  <form onSubmit={handleLogTime} className="flex flex-wrap gap-2 items-center p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <input
                      type="number"
                      step="0.25"
                      min="0.25"
                      value={timeHours}
                      onChange={(e) => setTimeHours(e.target.value)}
                      className="w-20 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                      placeholder="Hrs"
                    />
                    <input
                      type="text"
                      value={timeNote}
                      onChange={(e) => setTimeNote(e.target.value)}
                      className="flex-1 min-w-[140px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                      placeholder="What did you work on?"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-[#36C8AE] text-[#101526] text-xs font-bold hover:brightness-95"
                    >
                      Log Time
                    </button>
                  </form>

                  <div className="space-y-2">
                    {(task.time_logs || []).length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-6">No time entries logged yet.</p>
                    ) : (
                      (task.time_logs || []).map((tl) => (
                        <div key={tl.id} className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-slate-100 text-xs">
                          <div>
                            <p className="font-semibold text-slate-800">{tl.user_name}</p>
                            {tl.note && <p className="text-[11px] text-slate-500">{tl.note}</p>}
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-[#7157DB]">{Number(tl.hours)}h</span>
                            <p className="text-[10px] text-slate-400">{formatDateShort(tl.logged_at)}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {tab === 'activity' && (
                <div className="space-y-3">
                  {(task.activity || []).length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-8">No activity recorded yet.</p>
                  ) : (
                    (task.activity || []).map((a) => (
                      <div key={a.id} className="flex items-start gap-2.5 text-xs">
                        <span className="w-2 h-2 rounded-full bg-[#7157DB] mt-1.5 shrink-0" />
                        <div className="flex-1">
                          <p className="text-slate-800">
                            <span className="font-bold">{a.actor_name}</span>{' '}
                            <span className="text-slate-500">{a.details}</span>
                          </p>
                          <span className="text-[10px] text-slate-400">{new Date(a.created_at).toLocaleString()}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
