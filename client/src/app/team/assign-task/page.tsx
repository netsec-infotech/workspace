'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  Calendar,
  UploadCloud,
  X,
  Send,
  Paperclip,
  CheckSquare,
  Search,
  ChevronDown,
  Check,
  UserCheck,
} from 'lucide-react';
import { apiFetch, apiJson } from '@/lib/api';

interface EligibleUser {
  id: number;
  name: string;
  designation?: string;
  department?: string;
  avatar_img?: string;
  role?: string;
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

export default function AssignTaskPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [projects, setProjects] = useState<Array<{ id: number; title: string }>>([]);
  const [members, setMembers] = useState<EligibleUser[]>([]);
  const [channels, setChannels] = useState<Array<{ id: number; name: string }>>([]);

  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const [department, setDepartment] = useState('Engineering');
  const [priority, setPriority] = useState('HIGH');
  const [taskType, setTaskType] = useState('Development');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('4');
  const [tagsText, setTagsText] = useState('UI/UX, Backend');
  const [uploadedFiles, setUploadedFiles] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const [postToChannelId, setPostToChannelId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiJson('/api/projects')
      .then((r) => setProjects(Array.isArray(r) ? r.map((p: any) => ({ id: p.id, title: p.title })) : []))
      .catch(() => {});

    // Merge real users from /api/auth/users and /api/team so newly created employees always appear
    Promise.all([
      apiJson('/api/auth/users').catch(() => []),
      apiJson('/api/team').catch(() => []),
    ]).then(([usersRes, teamRes]) => {
      const map = new Map<number, EligibleUser>();
      const addList = (arr: any) => {
        if (!Array.isArray(arr)) return;
        for (const u of arr) {
          if (!u || !u.id || !u.name) continue;
          map.set(Number(u.id), {
            id: Number(u.id),
            name: String(u.name),
            designation: u.designation || u.role || 'Team Member',
            department: u.department || '',
            avatar_img: u.avatar_img || '',
            role: u.role || '',
          });
        }
      };
      addList(usersRes);
      addList(teamRes);
      setMembers(Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name)));
    });

    apiJson('/api/chat/channels')
      .then((r) => setChannels(Array.isArray(r) ? r : []))
      .catch(() => {});
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Smart dynamic filtering: matches prefix first (e.g. J -> Ja -> Jat), then substring
  const filteredMembers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return members;
    const prefix = members.filter((m) => m.name.toLowerCase().startsWith(q));
    const others = members.filter(
      (m) =>
        !m.name.toLowerCase().startsWith(q) &&
        `${m.name} ${m.designation || ''} ${m.department || ''}`.toLowerCase().includes(q)
    );
    return [...prefix, ...others];
  }, [members, userSearch]);

  const toggleMember = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedMembers = useMemo(
    () => members.filter((m) => selectedIds.includes(m.id)),
    [members, selectedIds]
  );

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
      setUploadedFiles((prev) => [...prev, { id: saved.id, name: saved.name, size: saved.size, mimeType: saved.mimeType }]);
      showGlobalToast('Attached', saved.name, 'success');
    } catch (err: any) {
      showGlobalToast('Upload Error', err.message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return showGlobalToast('Validation', 'Please enter a task title', 'warning');
    if (selectedMembers.length === 0) return showGlobalToast('Validation', 'Please assign at least one employee', 'warning');
    setSubmitting(true);
    try {
      const proj = projects.find((p) => String(p.id) === projectId);
      const primary = selectedMembers[0];
      const tags = tagsText.split(',').map((t) => t.trim()).filter(Boolean);

      const created = await apiJson('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          project_id: proj ? proj.id : null,
          project_name: proj ? proj.title : 'Internal',
          priority,
          status: 'TO DO',
          department,
          task_type: taskType,
          assignee_id: primary.id,
          assignee_name: primary.name,
          assignees: selectedMembers.map((m) => ({ id: m.id, name: m.name })),
          tags,
          labels: tags.slice(0, 3),
          attachments: uploadedFiles,
          start_date: startDate || null,
          due_date: dueDate || null,
          estimated_hours: Number(estimatedHours || 0),
        }),
      });

      if (postToChannelId) {
        const mentions = selectedMembers.map((m) => `@${m.name}`).join(' ');
        await apiJson(`/api/chat/channels/${postToChannelId}/messages`, {
          method: 'POST',
          body: JSON.stringify({
            body: `Assigned new task ${created.task_code}: "${created.title}" to ${mentions}${dueDate ? ` (Due: ${dueDate})` : ''}`,
          }),
        }).catch(() => {});
      }

      showGlobalToast('Task Assigned', `${created.task_code} assigned to ${selectedMembers.map((m) => m.name).join(', ')}`, 'success');
      router.push('/tasks?view=list');
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to assign task', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Header title="Assign New Task" subtitle="Create, assign teammates, attach files & notify group chat" />
      <main className="p-4 sm:p-6 lg:p-8 w-full space-y-6 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/tasks" className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-[#101526]">Assign New Task</h1>
              <p className="text-xs text-slate-500">Directly connected to PostgreSQL and real-time employee directory.</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 space-y-6 shadow-2xs w-full">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-[#2E1A47] text-white flex items-center justify-center">
              <CheckSquare className="w-4 h-4" />
            </div>
            <h2 className="text-sm font-bold text-[#101526]">Task Specification</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Task Title *</label>
              <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Audit perimeter firewall rules & update SOC playbook" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" />
            </div>

            {/* SMART SEARCHABLE MULTI-SELECT ASSIGNEE DROPDOWN */}
            <div className="sm:col-span-2 lg:col-span-3 relative" ref={dropdownRef}>
              <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-[#7157DB]" /> Assign Employees (Searchable) *
              </label>

              {/* Selected chips + search input */}
              <div
                onClick={() => setDropdownOpen(true)}
                className={`min-h-[46px] px-3 py-2 rounded-xl border bg-slate-50 flex flex-wrap items-center gap-2 cursor-text transition-colors ${dropdownOpen ? 'border-[#7157DB] bg-white ring-2 ring-[#7157DB]/15' : 'border-slate-200'}`}
              >
                {selectedMembers.map((m) => (
                  <span key={m.id} className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full bg-[#2E1A47] text-white text-[11px] font-semibold">
                    <span className="w-5 h-5 rounded-full bg-[#7157DB] text-[9px] font-bold flex items-center justify-center">
                      {getInitials(m.name)}
                    </span>
                    <span>{m.name}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMember(m.id);
                      }}
                      className="hover:text-rose-300"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}

                <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={userSearch}
                    onFocus={() => setDropdownOpen(true)}
                    onChange={(e) => {
                      setUserSearch(e.target.value);
                      setDropdownOpen(true);
                    }}
                    placeholder={selectedMembers.length === 0 ? 'Type name (e.g., J, Ja, Jat) to search employees...' : 'Add another employee...'}
                    className="w-full bg-transparent text-xs focus:outline-none text-slate-800"
                  />
                </div>
                <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
              </div>

              {/* Dynamic Dropdown Results */}
              {dropdownOpen && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 max-h-72 overflow-y-auto p-2 space-y-1">
                  {filteredMembers.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      No employees match &quot;{userSearch}&quot;.
                    </div>
                  ) : (
                    filteredMembers.map((m) => {
                      const isSelected = selectedIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleMember(m.id)}
                          className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${isSelected ? 'bg-purple-50 border border-[#7157DB]/30' : 'hover:bg-slate-50 border border-transparent'}`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {m.avatar_img ? (
                              <img src={m.avatar_img} alt={m.name} className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200" />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#2E1A47] to-[#7157DB] text-white text-xs font-bold flex items-center justify-center shrink-0">
                                {getInitials(m.name)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#101526] truncate">{m.name}</div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {m.designation || m.role || 'Employee'}
                                {m.department ? ` · ${m.department}` : ''}
                              </div>
                            </div>
                          </div>
                          {isSelected && (
                            <span className="w-6 h-6 rounded-full bg-[#7157DB] text-white flex items-center justify-center shrink-0">
                              <Check className="w-3.5 h-3.5" />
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
              <label className="block font-semibold text-slate-700 mb-1">Project</label>
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <option value="">Internal / No Project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <option value="URGENT">Urgent</option>
                <option value="HIGH">High</option>
                <option value="NORMAL">Normal</option>
                <option value="LOW">Low</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Department</label>
              <select value={department} onChange={(e) => setDepartment(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50">
                {['Engineering', 'Cybersecurity', 'SOC', 'NOC', 'Design', 'HR', 'Finance', 'Sales', 'Marketing'].map((d) => <option key={d}>{d}</option>)}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1"><Calendar className="w-3 h-3" /> Start Date</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50" />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1"><Calendar className="w-3 h-3" /> Due Date</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50" />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Estimated Hours</label>
              <input type="number" step="0.5" min="0" value={estimatedHours} onChange={(e) => setEstimatedHours(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50" />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Task Type</label>
              <input value={taskType} onChange={(e) => setTaskType(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50" />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tags (comma separated)</label>
              <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50" />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Notify Group Chat (optional)</label>
              <select value={postToChannelId} onChange={(e) => setPostToChannelId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <option value="">Do not post to chat</option>
                {channels.map((ch) => <option key={ch.id} value={ch.id}># {ch.name}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Description</label>
            <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe deliverables, acceptance criteria, or technical context..." className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" />
          </div>

          <div className="space-y-2">
            <label className="block font-semibold text-slate-700">Attachments (Images, PDFs, Docs)</label>
            <div onClick={() => fileInputRef.current?.click()} className="border-2 border-dashed border-slate-200 rounded-xl p-5 text-center cursor-pointer hover:border-[#7157DB] hover:bg-purple-50/30 transition-colors">
              <UploadCloud className="w-6 h-6 text-[#7157DB] mx-auto mb-1" />
              <p className="font-semibold text-slate-700">{uploading ? 'Uploading...' : 'Click to attach files or images'}</p>
              <input ref={fileInputRef} type="file" onChange={handleFileUpload} className="hidden" />
            </div>
            {uploadedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {uploadedFiles.map((f, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
                    <Paperclip className="w-3 h-3" /> {f.name}
                    <button type="button" onClick={() => setUploadedFiles((p) => p.filter((_, idx) => idx !== i))}><X className="w-3 h-3" /></button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <Link href="/tasks" className="px-5 py-2.5 rounded-xl border border-slate-200 font-semibold text-slate-600 hover:bg-slate-50">Cancel</Link>
            <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white font-bold disabled:opacity-50">
              <Send className="w-3.5 h-3.5" /> {submitting ? 'Assigning...' : 'Assign Task'}
            </button>
          </div>
        </form>
      </main>
    </>
  );
}
