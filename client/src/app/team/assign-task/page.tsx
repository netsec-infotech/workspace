'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  Calendar,
  Clock,
  FileText,
  Users,
  Layers,
  ListChecks,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Repeat,
  ShieldCheck,
  Tag,
  Link2,
  UploadCloud,
  Paperclip,
  X,
  Save,
  Send,
  Search,
  Check,
  Sparkles,
} from 'lucide-react';
import { apiFetch, apiJson } from '@/lib/api';
import EmployeeMultiSelect, { EligibleEmployee } from '@/components/tasks/EmployeeMultiSelect';
import RichTextEditor from '@/components/tasks/RichTextEditor';
import ChecklistBuilder, {
  DraftChecklist,
  calcChecklistProgress,
} from '@/components/tasks/ChecklistBuilder';

interface SubtaskDraft {
  id: string;
  title: string;
  description: string;
  assigneeIds: number[];
  reviewerId: number | null;
  priority: string;
  status: string;
  dueDate: string;
  estimatedHours: string;
  expanded: boolean;
  checklists: DraftChecklist[];
}

interface ExistingTaskRef {
  id: number;
  task_code: string;
  title: string;
  status: string;
}

const DEPARTMENTS = [
  'Engineering',
  'Cybersecurity',
  'SOC',
  'NOC',
  'Infrastructure',
  'Compliance',
  'Design',
  'HR',
  'Finance',
  'Sales',
  'Marketing',
];

const TASK_TYPES = [
  'Development',
  'Security',
  'Audit',
  'Infrastructure',
  'Design / UI',
  'Bug Fix',
  'Documentation',
  'Testing',
  'Automation',
  'Onboarding',
  'Maintenance',
  'General',
];

const STATUS_OPTIONS = [
  { key: 'OPEN', label: 'Open' },
  { key: 'TO DO', label: 'To Do' },
  { key: 'IN PROGRESS', label: 'In Progress' },
  { key: 'UNDER REVIEW', label: 'Under Review' },
  { key: 'TESTING', label: 'Testing' },
  { key: 'ON HOLD', label: 'On Hold' },
  { key: 'BLOCKED', label: 'Blocked' },
  { key: 'COMPLETED', label: 'Completed' },
];

const PRIORITY_OPTIONS = ['URGENT', 'HIGH', 'NORMAL', 'LOW'];

export default function AssignTaskPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const depDropdownRef = useRef<HTMLDivElement>(null);

  // Remote options from PostgreSQL
  const [projects, setProjects] = useState<Array<{ id: number; title: string }>>([]);
  const [members, setMembers] = useState<EligibleEmployee[]>([]);
  const [existingTasks, setExistingTasks] = useState<ExistingTaskRef[]>([]);
  const [channels, setChannels] = useState<Array<{ id: number; name: string }>>([]);
  const [statuses, setStatuses] = useState(STATUS_OPTIONS);

  // 1. Task Information
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [taskType, setTaskType] = useState('Development');
  const [priority, setPriority] = useState('HIGH');
  const [status, setStatus] = useState('TO DO');

  // 2. Assignment & Schedule
  const [department, setDepartment] = useState('Engineering');
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<number[]>([]);
  const [reviewerId, setReviewerId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('');
  const [actualHours, setActualHours] = useState('');

  // 3. Task Structure (Subtasks & Checklists)
  const [structureTab, setStructureTab] = useState<'subtasks' | 'checklists'>('subtasks');
  const [subtasks, setSubtasks] = useState<SubtaskDraft[]>([]);
  const [checklists, setChecklists] = useState<DraftChecklist[]>([]);

  // 4. Additional Settings
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [dependencyIds, setDependencyIds] = useState<number[]>([]);
  const [depSearch, setDepSearch] = useState('');
  const [depOpen, setDepOpen] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurFrequency, setRecurFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'quarterly'>('weekly');
  const [recurInterval, setRecurInterval] = useState('1');
  const [uploadedFiles, setUploadedFiles] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const [postToChannelId, setPostToChannelId] = useState('');

  // Submit state
  const [submitting, setSubmitting] = useState(false);
  const [submittingMode, setSubmittingMode] = useState<'draft' | 'assign' | null>(null);

  useEffect(() => {
    apiJson('/api/projects')
      .then((r) =>
        setProjects(Array.isArray(r) ? r.map((p: any) => ({ id: Number(p.id), title: String(p.title) })) : [])
      )
      .catch(() => {});

    apiJson('/api/tasks/assignees')
      .then((usersRes) => {
        if (!Array.isArray(usersRes)) return;
        const list: EligibleEmployee[] = usersRes
          .filter((u: any) => u && u.id && u.name)
          .map((u: any) => ({
            id: Number(u.id),
            name: String(u.name),
            designation: u.designation || u.role || 'Team Member',
            department: u.department || '',
            avatar_img: u.avatar_img || '',
            role: u.role || '',
          }));
        setMembers(list);
      })
      .catch(() => setMembers([]));

    apiJson('/api/tasks/meta')
      .then((meta: any) => {
        if (meta?.statuses && Array.isArray(meta.statuses) && meta.statuses.length > 0) {
          setStatuses(
            meta.statuses.map((s: any) => ({
              key: String(s.status_key),
              label: String(s.label),
            }))
          );
        }
      })
      .catch(() => {});

    apiJson('/api/tasks')
      .then((r) => {
        if (!Array.isArray(r)) return;
        setExistingTasks(
          r.map((t: any) => ({
            id: Number(t.id),
            task_code: String(t.task_code || `TSK-${t.id}`),
            title: String(t.title || ''),
            status: String(t.status || ''),
          }))
        );
      })
      .catch(() => {});

    apiJson('/api/chat/channels')
      .then((r) => setChannels(Array.isArray(r) ? r : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (depDropdownRef.current && !depDropdownRef.current.contains(e.target as Node)) {
        setDepOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Subtask actions
  const addSubtask = () => {
    const next: SubtaskDraft = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: '',
      description: '',
      assigneeIds: [],
      reviewerId: null,
      priority: 'NORMAL',
      status: 'TO DO',
      dueDate: dueDate || '',
      estimatedHours: '',
      expanded: true,
      checklists: [],
    };
    setSubtasks((prev) => [...prev, next]);
    setStructureTab('subtasks');
  };

  const updateSubtask = (id: string, patch: Partial<SubtaskDraft>) => {
    setSubtasks((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeSubtask = (id: string) => {
    setSubtasks((prev) => prev.filter((s) => s.id !== id));
  };

  const addChecklistDirect = () => {
    const next: DraftChecklist = {
      id: `cl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Checklist ${checklists.length + 1}`,
      items: [],
    };
    setChecklists((prev) => [...prev, next]);
    setStructureTab('checklists');
  };

  // Live progress preview calculation (matches backend policy)
  const progressPreview = useMemo(() => {
    const validSubtasks = subtasks.filter((s) => s.title.trim().length > 0);
    const subtaskProgressList = validSubtasks.map((s) => {
      const pct =
        s.status.toUpperCase() === 'COMPLETED' ? 100 : calcChecklistProgress(s.checklists);
      return { id: s.id, title: s.title, progress: pct };
    });

    const mainClPct = calcChecklistProgress(checklists);
    const hasMainClItems = checklists.some((c) => c.items.some((i) => i.title.trim().length > 0));
    const parts: number[] = [];
    if (hasMainClItems) parts.push(mainClPct);
    if (subtaskProgressList.length > 0) {
      const avgSub =
        subtaskProgressList.reduce((acc, s) => acc + s.progress, 0) /
        subtaskProgressList.length;
      parts.push(avgSub);
    }
    const overall =
      status.toUpperCase() === 'COMPLETED'
        ? 100
        : parts.length > 0
          ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length)
          : 0;

    // Per-employee checklist progress breakdown
    const allItems = [
      ...checklists.flatMap((c) => c.items),
      ...subtasks.flatMap((s) => s.checklists.flatMap((c) => c.items)),
    ].filter((i) => i.title.trim().length > 0 && i.assignee_id);

    const empMap = new Map<number, { name: string; total: number; done: number }>();
    for (const it of allItems) {
      const eid = Number(it.assignee_id);
      const emp = members.find((m) => m.id === eid);
      if (!empMap.has(eid)) {
        empMap.set(eid, { name: emp?.name || `User #${eid}`, total: 0, done: 0 });
      }
      const entry = empMap.get(eid)!;
      entry.total += 1;
      if (it.is_completed) entry.done += 1;
    }

    const byEmployee = Array.from(empMap.entries()).map(([id, v]) => ({
      id,
      name: v.name,
      done: v.done,
      total: v.total,
      progress: v.total > 0 ? Math.round((v.done / v.total) * 100) : 0,
    }));

    return { overall, mainClPct, subtaskProgressList, byEmployee };
  }, [subtasks, checklists, status, members]);

  // Tags helpers
  const addTag = () => {
    const clean = tagInput.trim().replace(/,$/, '');
    if (!clean) return;
    if (!tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput('');
  };

  const removeTag = (tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  };

  // Dependencies filtering
  const filteredDependencies = useMemo(() => {
    const q = depSearch.trim().toLowerCase();
    if (!q) return existingTasks;
    return existingTasks.filter((t) =>
      `${t.task_code} ${t.title} ${t.status}`.toLowerCase().includes(q)
    );
  }, [existingTasks, depSearch]);

  const toggleDependency = (id: number) => {
    setDependencyIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // File upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('module', 'tasks');
      fd.append('category', 'Task Attachment');
      const res = await apiFetch('/api/files', { method: 'POST', body: fd });
      if (!res.ok) throw new Error('File upload failed');
      const saved = await res.json();
      setUploadedFiles((prev) => [
        ...prev,
        { id: saved.id, name: saved.name, size: saved.size, mimeType: saved.mimeType },
      ]);
      showGlobalToast('Attached', saved.name, 'success');
    } catch (err: any) {
      showGlobalToast('Upload Error', err.message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const serializeChecklists = (list: DraftChecklist[]) =>
    list
      .map((cl) => ({
        title: cl.title.trim() || 'Checklist',
        items: cl.items
          .filter((it) => it.title.trim().length > 0)
          .map((it) => ({
            title: it.title.trim(),
            assignee_id: it.assignee_id,
            due_date: it.due_date || null,
            is_completed: it.is_completed,
          })),
      }))
      .filter((cl) => cl.title.length > 0 || cl.items.length > 0);

  const handleSave = async (isDraft: boolean) => {
    if (submitting) return;
    if (!title.trim()) {
      return showGlobalToast('Validation', 'Task Title is required.', 'warning');
    }
    if (!isDraft) {
      if (projects.length > 0 && !projectId) {
        return showGlobalToast('Validation', 'Please select a Project.', 'warning');
      }
      if (!taskType.trim()) {
        return showGlobalToast('Validation', 'Task Type is required.', 'warning');
      }
      if (!priority) {
        return showGlobalToast('Validation', 'Priority is required.', 'warning');
      }
      if (!status) {
        return showGlobalToast('Validation', 'Status is required.', 'warning');
      }
      const emptySubtask = subtasks.some((s) => !s.title.trim());
      if (emptySubtask) {
        setStructureTab('subtasks');
        return showGlobalToast('Validation', 'Every subtask needs a title (or remove empty ones).', 'warning');
      }
    }

    setSubmitting(true);
    setSubmittingMode(isDraft ? 'draft' : 'assign');
    try {
      const proj = projects.find((p) => String(p.id) === projectId);
      const uniqueAssigneeIds = Array.from(new Set(selectedAssigneeIds));
      const payload = {
        title: title.trim(),
        description,
        project_id: proj ? proj.id : null,
        project_name: proj ? proj.title : 'Internal',
        task_type: taskType,
        priority,
        status,
        department,
        assignees: uniqueAssigneeIds.map((id) => ({ id })),
        reviewer_id: reviewerId,
        start_date: startDate || null,
        due_date: dueDate || null,
        estimated_hours: estimatedHours ? Number(estimatedHours) : 0,
        actual_hours: actualHours ? Number(actualHours) : 0,
        tags,
        labels: tags.slice(0, 3),
        dependencies: dependencyIds,
        attachments: uploadedFiles,
        recurrence_rule: isRecurring
          ? { frequency: recurFrequency, interval: Math.max(1, Number(recurInterval || 1)), enabled: true }
          : null,
        is_draft: isDraft,
        checklists: serializeChecklists(checklists),
        subtasks: subtasks
          .filter((s) => s.title.trim().length > 0)
          .map((s) => ({
            title: s.title.trim(),
            description: s.description.trim(),
            assignees: Array.from(new Set(s.assigneeIds)).map((id) => ({ id })),
            reviewer_id: s.reviewerId,
            priority: s.priority,
            status: s.status,
            due_date: s.dueDate || null,
            estimated_hours: s.estimatedHours ? Number(s.estimatedHours) : 0,
            checklists: serializeChecklists(s.checklists),
          })),
      };

      const created = await apiJson('/api/tasks/builder', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!isDraft && postToChannelId) {
        const assignedNames = members
          .filter((m) => uniqueAssigneeIds.includes(m.id))
          .map((m) => `@${m.name}`)
          .join(' ');
        await apiJson(`/api/chat/channels/${postToChannelId}/messages`, {
          method: 'POST',
          body: JSON.stringify({
            body: `Assigned new task ${created.task_code}: "${created.title}"${assignedNames ? ` to ${assignedNames}` : ''}${dueDate ? ` (Due: ${dueDate})` : ''}`,
          }),
        }).catch(() => {});
      }

      if (isDraft) {
        showGlobalToast('Draft Saved', `${created.task_code} saved as draft (no notifications sent).`, 'success');
      } else {
        showGlobalToast(
          'Task Assigned',
          `${created.task_code} created with ${payload.subtasks.length} subtask(s) & ${payload.checklists.length} checklist(s).`,
          'success'
        );
      }
      router.push('/tasks?view=list');
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to save task', 'error');
    } finally {
      setSubmitting(false);
      setSubmittingMode(null);
    }
  };

  const handleCancel = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/tasks?view=list');
    }
  };

  const totalChecklistCount =
    checklists.length + subtasks.reduce((acc, s) => acc + s.checklists.length, 0);
  const hasStructure = subtasks.length > 0 || checklists.length > 0;

  return (
    <>
      <Header
        title="Assign Task"
        subtitle="Create a main task, assign employees, add subtasks & checklists in one workflow"
      />
      <main className="p-4 sm:p-5 lg:p-6 w-full space-y-4 text-xs">
        {/* Top Breadcrumb Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/tasks"
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
              aria-label="Back to tasks"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-lg font-bold text-[#101526] leading-tight">Assign Task</h1>
              <p className="text-[11px] text-slate-500">
                Single-page builder · Persisted transactionally to PostgreSQL
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-2xs">
            <span className="text-[11px] font-semibold text-slate-500">Live Progress</span>
            <div className="w-24 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7157DB] to-[#36C8AE] transition-all duration-200"
                style={{ width: `${progressPreview.overall}%` }}
              />
            </div>
            <span className="text-[11px] font-bold text-[#101526] tabular-nums">
              {progressPreview.overall}%
            </span>
          </div>
        </div>

        {/* SECTION 1: TASK INFORMATION */}
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#2E1A47] text-white flex items-center justify-center">
              <FileText className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#101526]">Task Information</h2>
              <p className="text-[11px] text-slate-500">Core task details and classification</p>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left column: Title + Rich-Text Description */}
            <div className="lg:col-span-7 space-y-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Task Title <span className="text-[#DC4545]">*</span>
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Website Development & Security Hardening"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:ring-2 focus:ring-[#7157DB]/15 focus:outline-none text-sm font-medium text-[#101526]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <RichTextEditor
                  value={description}
                  onChange={setDescription}
                  minHeight="148px"
                />
              </div>
            </div>

            {/* Right column: Project, Task Type, Priority, Status */}
            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5 content-start">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Project {projects.length > 0 && <span className="text-[#DC4545]">*</span>}
                </label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none text-slate-800"
                >
                  <option value="">{projects.length > 0 ? 'Select a project...' : 'Internal / No Project'}</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Task Type <span className="text-[#DC4545]">*</span>
                </label>
                <select
                  value={taskType}
                  onChange={(e) => setTaskType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none text-slate-800"
                >
                  {TASK_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Priority <span className="text-[#DC4545]">*</span>
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none text-slate-800"
                  >
                    {PRIORITY_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Status <span className="text-[#DC4545]">*</span>
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none text-slate-800"
                  >
                    {statuses.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: ASSIGNMENT & SCHEDULE */}
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-visible">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 rounded-t-2xl flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#7157DB] text-white flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#101526]">Assignment &amp; Schedule</h2>
              <p className="text-[11px] text-slate-500">
                Assign team members, reviewer, timeline, and effort estimates
              </p>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none text-slate-800"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-6">
              <label className="block font-semibold text-slate-700 mb-1">
                Assignees{' '}
                <span className="text-slate-400 font-normal">
                  ({selectedAssigneeIds.length} selected)
                </span>
              </label>
              <EmployeeMultiSelect
                employees={members}
                selectedIds={selectedAssigneeIds}
                onChange={setSelectedAssigneeIds}
                multiple
                placeholder="Search employees by name, role, or department..."
                aria-label="Assign employees"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block font-semibold text-slate-700 mb-1">
                Reviewer <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <EmployeeMultiSelect
                employees={members}
                selectedIds={reviewerId ? [reviewerId] : []}
                onChange={(ids) => setReviewerId(ids[0] ?? null)}
                multiple={false}
                placeholder="Search reviewer..."
                aria-label="Select reviewer"
              />
            </div>

            <div className="lg:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" /> Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none text-slate-800"
              />
            </div>

            <div className="lg:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" /> Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none text-slate-800"
              />
            </div>

            <div className="lg:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" /> Estimated Hours
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none text-slate-800"
              />
            </div>

            <div className="lg:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" /> Actual Hours
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={actualHours}
                onChange={(e) => setActualHours(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none text-slate-800"
              />
            </div>
          </div>
        </section>

        {/* SECTION 3: TASK STRUCTURE – SUBTASKS & CHECKLISTS */}
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-visible">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 rounded-t-2xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#16A58A] text-white flex items-center justify-center">
                <Layers className="w-3.5 h-3.5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#101526]">
                  Task Structure – Subtasks &amp; Checklists
                </h2>
                <p className="text-[11px] text-slate-500">
                  Break work into subtasks and employee-owned checklists inline
                </p>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
              <button
                type="button"
                onClick={() => setStructureTab('subtasks')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  structureTab === 'subtasks'
                    ? 'bg-white text-[#101526] shadow-2xs border border-slate-200/70'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-[#7157DB]" />
                <span>Subtasks ({subtasks.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setStructureTab('checklists')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  structureTab === 'checklists'
                    ? 'bg-white text-[#101526] shadow-2xs border border-slate-200/70'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5 text-[#16A58A]" />
                <span>Checklists ({totalChecklistCount})</span>
              </button>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {/* Empty State when neither subtasks nor checklists exist */}
            {!hasStructure ? (
              <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 py-10 px-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-50 border border-[#7157DB]/20 text-[#7157DB] flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-[#101526]">Add Subtasks or Checklists</h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Split this task into trackable subtasks with independent assignees, or create employee-specific checklists with individual completion tracking.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={addSubtask}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#7157DB] text-white hover:bg-[#5E44C7] shadow-2xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Subtask
                  </button>
                  <button
                    type="button"
                    onClick={addChecklistDirect}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-[#101526] hover:border-[#16A58A] hover:text-[#16A58A] transition-colors"
                  >
                    <ListChecks className="w-3.5 h-3.5" /> Add Checklist
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* SUBTASKS TAB */}
                {structureTab === 'subtasks' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {subtasks.length} subtask{subtasks.length === 1 ? '' : 's'} configured
                      </span>
                      <button
                        type="button"
                        onClick={addSubtask}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#7157DB] text-white hover:bg-[#5E44C7] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Subtask
                      </button>
                    </div>

                    {subtasks.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 space-y-2">
                        <p>No subtasks yet. Click <strong>+ Add Subtask</strong> to break down this task.</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {subtasks.map((sub, idx) => {
                          const subPct =
                            sub.status.toUpperCase() === 'COMPLETED'
                              ? 100
                              : calcChecklistProgress(sub.checklists);
                          return (
                            <div
                              key={sub.id}
                              className="rounded-xl border border-slate-200 bg-white overflow-visible shadow-2xs"
                            >
                              {/* Subtask header row */}
                              <div className="px-4 py-2.5 bg-slate-50/70 rounded-t-xl flex items-center gap-2.5 border-b border-slate-100">
                                <button
                                  type="button"
                                  onClick={() => updateSubtask(sub.id, { expanded: !sub.expanded })}
                                  className="p-1 rounded-lg hover:bg-slate-200/70 text-slate-500"
                                  title={sub.expanded ? 'Collapse details' : 'Expand details'}
                                >
                                  {sub.expanded ? (
                                    <ChevronUp className="w-4 h-4" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4" />
                                  )}
                                </button>
                                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#2E1A47] text-white">
                                  SUB-{idx + 1}
                                </span>
                                <input
                                  type="text"
                                  value={sub.title}
                                  onChange={(e) => updateSubtask(sub.id, { title: e.target.value })}
                                  placeholder="Subtask title (required)..."
                                  className="flex-1 bg-transparent text-xs font-bold text-[#101526] focus:outline-none placeholder:font-normal placeholder:text-slate-400"
                                />
                                <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap">
                                  {sub.checklists.length} checklist{sub.checklists.length === 1 ? '' : 's'} · {subPct}%
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeSubtask(sub.id)}
                                  title="Remove subtask"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC4545] hover:bg-rose-50 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Subtask expanded body */}
                              {sub.expanded && (
                                <div className="p-4 space-y-4">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                                    <div className="sm:col-span-2 lg:col-span-3">
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Assigned Employee(s)
                                      </label>
                                      <EmployeeMultiSelect
                                        employees={members}
                                        selectedIds={sub.assigneeIds}
                                        onChange={(ids) => updateSubtask(sub.id, { assigneeIds: ids })}
                                        multiple
                                        compact
                                        placeholder="Assign employees to subtask..."
                                      />
                                    </div>

                                    <div className="sm:col-span-2 lg:col-span-3">
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Reviewer
                                      </label>
                                      <EmployeeMultiSelect
                                        employees={members}
                                        selectedIds={sub.reviewerId ? [sub.reviewerId] : []}
                                        onChange={(ids) => updateSubtask(sub.id, { reviewerId: ids[0] ?? null })}
                                        multiple={false}
                                        compact
                                        placeholder="Optional reviewer..."
                                      />
                                    </div>

                                    <div className="lg:col-span-2">
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Priority
                                      </label>
                                      <select
                                        value={sub.priority}
                                        onChange={(e) => updateSubtask(sub.id, { priority: e.target.value })}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-[#7157DB]"
                                      >
                                        {PRIORITY_OPTIONS.map((p) => (
                                          <option key={p} value={p}>
                                            {p}
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    <div className="lg:col-span-2">
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Status
                                      </label>
                                      <select
                                        value={sub.status}
                                        onChange={(e) => updateSubtask(sub.id, { status: e.target.value })}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-[#7157DB]"
                                      >
                                        {statuses.map((s) => (
                                          <option key={s.key} value={s.key}>
                                            {s.label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Due Date
                                      </label>
                                      <input
                                        type="date"
                                        value={sub.dueDate}
                                        onChange={(e) => updateSubtask(sub.id, { dueDate: e.target.value })}
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-[#7157DB]"
                                      />
                                    </div>

                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                        Est. Hours
                                      </label>
                                      <input
                                        type="number"
                                        min="0"
                                        step="0.5"
                                        value={sub.estimatedHours}
                                        onChange={(e) => updateSubtask(sub.id, { estimatedHours: e.target.value })}
                                        placeholder="0"
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-[#7157DB]"
                                      />
                                    </div>
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                      Description <span className="font-normal text-slate-400">(optional)</span>
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={sub.description}
                                      onChange={(e) => updateSubtask(sub.id, { description: e.target.value })}
                                      placeholder="Optional notes or acceptance criteria for this subtask..."
                                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none text-xs"
                                    />
                                  </div>

                                  {/* Nested Checklist Builder inside Subtask */}
                                  <div className="pt-2 border-t border-slate-100">
                                    <ChecklistBuilder
                                      checklists={sub.checklists}
                                      onChange={(next) => updateSubtask(sub.id, { checklists: next })}
                                      employees={members}
                                      compact
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* CHECKLISTS TAB */}
                {structureTab === 'checklists' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-500">
                        Main task checklists ({checklists.length}) · Each item can have its own owner &amp; due date
                      </span>
                      <button
                        type="button"
                        onClick={addChecklistDirect}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#16A58A] text-white hover:bg-[#128973] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Checklist
                      </button>
                    </div>

                    {checklists.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                        No main task checklists yet. Click <strong>+ Add Checklist</strong> to create one.
                      </div>
                    ) : (
                      <ChecklistBuilder
                        checklists={checklists}
                        onChange={setChecklists}
                        employees={members}
                        hideAddHeader
                      />
                    )}
                  </div>
                )}

                {/* Employee-Specific Progress Breakdown */}
                {progressPreview.byEmployee.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                      Employee Checklist Progress Preview
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {progressPreview.byEmployee.map((emp) => (
                        <div
                          key={emp.id}
                          className="px-3 py-2 rounded-xl border border-slate-200/80 bg-slate-50/70 space-y-1"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-[#101526] truncate">{emp.name}</span>
                            <span className="font-bold text-[#7157DB] tabular-nums">
                              {emp.done}/{emp.total} ({emp.progress}%)
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#7157DB] to-[#36C8AE] transition-all duration-200"
                              style={{ width: `${emp.progress}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* SECTION 4: ADDITIONAL SETTINGS */}
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-visible">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 rounded-t-2xl flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#101526] text-white flex items-center justify-center">
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#101526]">Additional Settings</h2>
              <p className="text-[11px] text-slate-500">
                Optional tags, task dependencies, recurrence, and attachments
              </p>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Tags */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Tag className="w-3 h-3 text-slate-400" /> Tags
                </label>
                <div className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center gap-1.5 focus-within:bg-white focus-within:border-[#7157DB]">
                  {tags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-[#7157DB] text-[11px] font-semibold"
                    >
                      {t}
                      <button type="button" onClick={() => removeTag(t)} className="hover:text-[#DC4545]">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addTag();
                      }
                    }}
                    onBlur={addTag}
                    placeholder="Type tag & press Enter..."
                    className="flex-1 min-w-[120px] bg-transparent text-xs focus:outline-none text-slate-800"
                  />
                </div>
              </div>

              {/* Dependencies (searchable existing tasks) */}
              <div className="relative" ref={depDropdownRef}>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Link2 className="w-3 h-3 text-slate-400" /> Dependencies
                </label>
                <div
                  onClick={() => setDepOpen(true)}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border bg-slate-50 flex flex-wrap items-center gap-1.5 cursor-text ${
                    depOpen ? 'border-[#7157DB] bg-white ring-2 ring-[#7157DB]/15' : 'border-slate-200'
                  }`}
                >
                  {dependencyIds.map((did) => {
                    const t = existingTasks.find((x) => x.id === did);
                    if (!t) return null;
                    return (
                      <span
                        key={did}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#101526] text-white text-[10px] font-semibold"
                      >
                        <span className="font-mono">{t.task_code}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleDependency(did);
                          }}
                          className="hover:text-rose-300"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                  <div className="flex items-center gap-1 flex-1 min-w-[120px]">
                    <Search className="w-3 h-3 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={depSearch}
                      onFocus={() => setDepOpen(true)}
                      onChange={(e) => {
                        setDepSearch(e.target.value);
                        setDepOpen(true);
                      }}
                      placeholder="Search existing tasks..."
                      className="w-full bg-transparent text-xs focus:outline-none text-slate-800"
                    />
                  </div>
                </div>
                {depOpen && (
                  <div className="absolute left-0 right-0 mt-1 bg-white rounded-xl border border-slate-200 shadow-xl z-40 max-h-52 overflow-y-auto p-1.5 space-y-0.5">
                    {filteredDependencies.length === 0 ? (
                      <div className="py-4 text-center text-[11px] text-slate-400">
                        No matching tasks found.
                      </div>
                    ) : (
                      filteredDependencies.slice(0, 20).map((t) => {
                        const sel = dependencyIds.includes(t.id);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => toggleDependency(t.id)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs ${
                              sel ? 'bg-purple-50 text-[#7157DB] font-semibold' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <span className="truncate">
                              <span className="font-mono text-[10px] font-bold mr-1.5">{t.task_code}</span>
                              {t.title}
                            </span>
                            {sel && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Toggles */}
            <div className="grid grid-cols-1 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                <label className="flex items-center justify-between cursor-pointer gap-3">
                  <div className="flex items-center gap-2">
                    <Repeat className="w-4 h-4 text-[#7157DB]" />
                    <div>
                      <div className="text-xs font-bold text-[#101526]">Recurring Task</div>
                      <div className="text-[11px] text-slate-500">Automatically repeat on a schedule</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                    className="w-4 h-4 accent-[#7157DB] rounded cursor-pointer"
                  />
                </label>

                {isRecurring && (
                  <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/80">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                        Frequency
                      </label>
                      <select
                        value={recurFrequency}
                        onChange={(e) => setRecurFrequency(e.target.value as any)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                      >
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                        <option value="quarterly">Quarterly</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                        Every (Interval)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="30"
                        value={recurInterval}
                        onChange={(e) => setRecurInterval(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Optional Attachments & Notify Chat */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="space-y-2">
                <label className="block font-semibold text-slate-700">Attachments (optional)</label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-2 border border-dashed border-slate-300 rounded-xl px-4 py-2.5 cursor-pointer hover:border-[#7157DB] hover:bg-purple-50/40 transition-colors"
                >
                  <UploadCloud className="w-4 h-4 text-[#7157DB]" />
                  <span className="text-xs font-semibold text-slate-600">
                    {uploading ? 'Uploading...' : 'Click to attach files or images'}
                  </span>
                  <input ref={fileInputRef} type="file" onChange={handleFileUpload} className="hidden" />
                </div>
                {uploadedFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {uploadedFiles.map((f, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px]"
                      >
                        <Paperclip className="w-3 h-3 text-[#7157DB]" />
                        <span className="max-w-[160px] truncate">{f.name}</span>
                        <button
                          type="button"
                          onClick={() => setUploadedFiles((p) => p.filter((_, idx) => idx !== i))}
                          className="text-slate-400 hover:text-[#DC4545]"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Notify Group Chat <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <select
                  value={postToChannelId}
                  onChange={(e) => setPostToChannelId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none text-slate-800"
                >
                  <option value="">Do not post to chat</option>
                  {channels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      # {ch.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* SECTION 5: BOTTOM ACTION BAR (sticky inside content column so it never overlaps the sidebar) */}
      <div className="sticky bottom-0 z-30 mt-2 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_16px_rgba(16,21,38,0.06)] px-4 sm:px-5 lg:px-6 py-3">
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-500">
            <span className="font-semibold text-[#101526]">
              {selectedAssigneeIds.length} Assignee{selectedAssigneeIds.length === 1 ? '' : 's'}
            </span>
            <span>·</span>
            <span>{subtasks.length} Subtask{subtasks.length === 1 ? '' : 's'}</span>
            <span>·</span>
            <span>{totalChecklistCount} Checklist{totalChecklistCount === 1 ? '' : 's'}</span>
            <span>·</span>
            <span className="font-bold text-[#7157DB]">{progressPreview.overall}% Preview</span>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              disabled={submitting}
              onClick={handleCancel}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border border-[#7157DB]/40 bg-purple-50 text-[#7157DB] hover:bg-purple-100 disabled:opacity-50 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              {submitting && submittingMode === 'draft' ? 'Saving Draft...' : 'Save as Draft'}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold bg-[#7157DB] text-white hover:bg-[#5E44C7] shadow-sm disabled:opacity-50 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting && submittingMode === 'assign' ? 'Assigning...' : 'Assign Task'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
