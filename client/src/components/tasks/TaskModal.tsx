'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { X, Plus, Calendar, Clock, Repeat, Layers, Search, ChevronDown, Check } from 'lucide-react';
import { apiJson } from '@/lib/api';
import { showGlobalToast } from '@/components/Header';
import {
  PRIORITIES,
  TaskCustomField,
  TaskLabelConfig,
  TaskStatusConfig,
} from './types';

interface MemberOption {
  id: number;
  name: string;
  designation?: string;
  department?: string;
  avatar_img?: string;
  role?: string;
}

interface TaskModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  statuses: TaskStatusConfig[];
  labels: TaskLabelConfig[];
  customFields: TaskCustomField[];
  projects: Array<{ id: number; title: string }>;
  members: MemberOption[];
  defaultBacklog?: boolean;
  defaultStatus?: string;
}

function getInitials(name?: string) {
  return String(name || 'U')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export default function TaskModal({
  open,
  onClose,
  onCreated,
  statuses,
  labels,
  customFields,
  projects,
  members,
  defaultBacklog = false,
  defaultStatus,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState<string>('');
  const [status, setStatus] = useState(defaultStatus || 'OPEN');
  const [priority, setPriority] = useState('NORMAL');
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<number[]>([]);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const assigneeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (assigneeRef.current && !assigneeRef.current.contains(e.target as Node)) {
        setAssigneeOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const filteredMembers = useMemo(() => {
    const q = assigneeSearch.trim().toLowerCase();
    if (!q) return members;
    const prefix = members.filter((m) => m.name.toLowerCase().startsWith(q));
    const others = members.filter(
      (m) =>
        !m.name.toLowerCase().startsWith(q) &&
        `${m.name} ${m.designation || ''} ${m.department || ''} ${m.role || ''}`.toLowerCase().includes(q)
    );
    return [...prefix, ...others];
  }, [members, assigneeSearch]);

  const selectedAssignees = useMemo(
    () => members.filter((m) => selectedAssigneeIds.includes(m.id)),
    [members, selectedAssigneeIds]
  );

  const toggleAssignee = (id: number) => {
    setSelectedAssigneeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };
  const [department, setDepartment] = useState('Engineering');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('4');
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
  const [isBacklog, setIsBacklog] = useState(defaultBacklog);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurFreq, setRecurFreq] = useState<'daily' | 'weekly' | 'monthly' | 'quarterly'>('weekly');
  const [customValues, setCustomValues] = useState<Record<string, any>>({});
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const toggleLabel = (name: string) => {
    setSelectedLabels((prev) =>
      prev.includes(name) ? prev.filter((l) => l !== name) : [...prev, name]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      const proj = projects.find((p) => String(p.id) === projectId);
      const primary = selectedAssignees[0] || null;

      await apiJson('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          project_id: proj ? proj.id : null,
          project_name: proj ? proj.title : 'Internal',
          status,
          priority,
          assignee_id: primary ? primary.id : null,
          assignee_name: primary ? primary.name : null,
          assignees: selectedAssignees.map((m) => ({ id: m.id, name: m.name })),
          department,
          start_date: startDate || null,
          due_date: dueDate || null,
          estimated_hours: Number(estimatedHours || 0),
          labels: selectedLabels,
          custom_fields: customValues,
          is_backlog: isBacklog,
          recurrence_rule: isRecurring ? { frequency: recurFreq, interval: 1, enabled: true } : null,
        }),
      });

      showGlobalToast('Task Created', `"${title.trim()}" added to NetSec Workspace`, 'success');
      setTitle('');
      setDescription('');
      setSelectedAssigneeIds([]);
      setAssigneeSearch('');
      setSelectedLabels([]);
      setDueDate('');
      setCustomValues({});
      onCreated();
      onClose();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to create task', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] bg-[#101526]/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-[#101526] to-[#292052] text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#7157DB]/30 border border-[#7157DB]/40 flex items-center justify-center">
              <Plus className="w-4 h-4 text-[#36C8AE]" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight">Create New Task</h3>
              <p className="text-[11px] text-slate-300">NEXUS Task Management · Persisted to PostgreSQL</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Task Title *</label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Audit perimeter firewall rules for Q4 compliance"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-[#7157DB] focus:ring-2 focus:ring-[#7157DB]/15"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Context, acceptance criteria, or deliverables..."
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#7157DB] focus:ring-2 focus:ring-[#7157DB]/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:outline-none focus:border-[#7157DB]"
              >
                <option value="">Internal / No Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>

            <div className="relative" ref={assigneeRef}>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assignee (Searchable)</label>
              <div
                onClick={() => setAssigneeOpen(true)}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border bg-slate-50 flex flex-wrap items-center gap-1.5 cursor-text transition-colors ${assigneeOpen ? 'border-[#7157DB] bg-white ring-2 ring-[#7157DB]/15' : 'border-slate-200'}`}
              >
                {selectedAssignees.map((m) => (
                  <span key={m.id} className="inline-flex items-center gap-1 pl-1 pr-1.5 py-0.5 rounded-full bg-[#2E1A47] text-white text-[10px] font-semibold">
                    <span className="w-4 h-4 rounded-full bg-[#7157DB] text-[8px] font-bold flex items-center justify-center">
                      {getInitials(m.name)}
                    </span>
                    <span className="truncate max-w-[110px]">{m.name}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleAssignee(m.id);
                      }}
                      className="hover:text-rose-300"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
                <div className="flex items-center gap-1 flex-1 min-w-[90px]">
                  <Search className="w-3 h-3 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={assigneeSearch}
                    onFocus={() => setAssigneeOpen(true)}
                    onChange={(e) => {
                      setAssigneeSearch(e.target.value);
                      setAssigneeOpen(true);
                    }}
                    placeholder={selectedAssignees.length === 0 ? 'Search name (e.g. J, Ja)...' : 'Add...'}
                    className="w-full bg-transparent text-xs focus:outline-none text-slate-800"
                  />
                </div>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${assigneeOpen ? 'rotate-180' : ''}`} />
              </div>

              {assigneeOpen && (
                <div className="absolute left-0 right-0 mt-1 bg-white rounded-xl border border-slate-200 shadow-xl z-50 max-h-56 overflow-y-auto p-1.5 space-y-0.5">
                  {filteredMembers.length === 0 ? (
                    <div className="py-5 text-center text-[11px] text-slate-400">
                      No employees match &quot;{assigneeSearch}&quot;.
                    </div>
                  ) : (
                    filteredMembers.map((m) => {
                      const isSelected = selectedAssigneeIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleAssignee(m.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 transition-colors ${isSelected ? 'bg-purple-50 border border-[#7157DB]/30' : 'hover:bg-slate-50 border border-transparent'}`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {m.avatar_img ? (
                              <img src={m.avatar_img} alt={m.name} className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200" />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#2E1A47] to-[#7157DB] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                                {getInitials(m.name)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#101526] truncate">{m.name}</div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {m.designation || m.role || 'Employee'}
                                {m.department ? ` · ${m.department}` : ''}
                              </div>
                            </div>
                          </div>
                          {isSelected && (
                            <span className="w-5 h-5 rounded-full bg-[#7157DB] text-white flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:outline-none focus:border-[#7157DB]"
              >
                {statuses.map((s) => (
                  <option key={s.status_key} value={s.status_key}>{s.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:outline-none focus:border-[#7157DB]"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" /> Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:outline-none focus:border-[#7157DB]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" /> Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:outline-none focus:border-[#7157DB]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" /> Estimated Hours
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:outline-none focus:border-[#7157DB]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:outline-none focus:border-[#7157DB]"
              >
                {['Engineering', 'Cybersecurity', 'SOC', 'NOC', 'Infrastructure', 'Compliance', 'Sales', 'HR', 'Finance', 'Marketing'].map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Labels */}
          {labels.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Labels</label>
              <div className="flex flex-wrap gap-1.5">
                {labels.map((lbl) => {
                  const active = selectedLabels.includes(lbl.name);
                  return (
                    <button
                      type="button"
                      key={lbl.id}
                      onClick={() => toggleLabel(lbl.name)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all ${
                        active ? 'text-white border-transparent shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                      }`}
                      style={active ? { backgroundColor: lbl.color } : undefined}
                    >
                      {lbl.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom Fields */}
          {customFields.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              {customFields.map((cf) => (
                <div key={cf.id}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{cf.label}</label>
                  {cf.field_type === 'select' ? (
                    <select
                      value={customValues[cf.field_key] || ''}
                      onChange={(e) => setCustomValues({ ...customValues, [cf.field_key]: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50"
                    >
                      <option value="">Select...</option>
                      {(cf.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input
                      type={cf.field_type === 'number' ? 'number' : cf.field_type === 'date' ? 'date' : 'text'}
                      value={customValues[cf.field_key] || ''}
                      onChange={(e) => setCustomValues({ ...customValues, [cf.field_key]: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Flags: Backlog & Recurrence */}
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isBacklog}
                onChange={(e) => setIsBacklog(e.target.checked)}
                className="rounded border-slate-300 text-[#7157DB]"
              />
              <Layers className="w-3.5 h-3.5 text-slate-400" />
              <span>Add to Backlog</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="rounded border-slate-300 text-[#7157DB]"
              />
              <Repeat className="w-3.5 h-3.5 text-slate-400" />
              <span>Recurring Task</span>
            </label>

            {isRecurring && (
              <select
                value={recurFreq}
                onChange={(e) => setRecurFreq(e.target.value as any)}
                className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50 font-semibold text-[#7157DB]"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
              </select>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="px-5 py-2 rounded-xl bg-[#7157DB] hover:bg-[#5e46c4] text-white text-xs font-bold shadow-sm disabled:opacity-50 transition-all"
            >
              {submitting ? 'Creating...' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
