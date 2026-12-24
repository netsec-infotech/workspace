'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import { useModulePermission } from '@/utils/rbac';
import {
  ArrowLeft,
  Edit2,
  Trash2,
  Copy,
  Plus,
  CheckCircle2,
  Folder,
  FileText,
  Download,
  Calendar,
  Layers,
  Clock,
  User,
  Users,
  Shield,
  Globe,
  Smartphone,
  Server,
  Database,
  ShoppingBag,
  Building2,
  Check,
  Lock,
  Tag,
  Activity,
  Send,
  Upload,
  DollarSign,
} from 'lucide-react';

interface TeamMember {
  name: string;
  role?: string;
  avatar?: string;
}

interface ProjectTask {
  id: string;
  title: string;
  assignee?: string;
  priority?: 'High' | 'Medium' | 'Low';
  dueDate?: string;
  done: boolean;
}

interface ProjectFile {
  id: string;
  name: string;
  size: string;
  type?: string;
  uploadedBy?: string;
  uploadedAt?: string;
}

interface ProjectActivity {
  id: string;
  action: string;
  user?: string;
  time: string;
}

interface ProjectItem {
  id: number;
  project_code: string;
  title: string;
  client_name: string;
  service: string;
  category?: string;
  status: 'In Progress' | 'Completed' | 'Planning' | 'On Hold' | 'Overdue';
  progress: number;
  start_date: string;
  due_date: string;
  days_left?: string;
  budget?: string;
  project_manager: string;
  team_members?: TeamMember[] | string;
  description: string;
  icon_bg: string;
  icon_type: string;
  project_type?: string;
  priority?: string;
  estimated_hours?: string;
  tags?: string[] | string;
  settings?: any;
  tasks?: ProjectTask[] | string;
  files?: ProjectFile[] | string;
  activity_log?: ProjectActivity[] | string;
  created_at?: string;
}

export default function ProjectDetailViewPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const { canCreate, canEdit, canDelete, isViewOnly } = useModulePermission('projects');

  const [project, setProject] = useState<ProjectItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'Overview' | 'Tasks' | 'Files' | 'Timeline'>('Overview');

  // Add Task Form State
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('Himanshu Chavda');
  const [newTaskPriority, setNewTaskPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');

  // Add File Form State
  const [showAddFile, setShowAddFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFileSize, setNewFileSize] = useState('1.5 MB');
  const [newFileType, setNewFileType] = useState('PDF');

  // Activity Comment Input
  const [activityNote, setActivityNote] = useState('');

  const parseJsonArray = <T,>(val: any): T[] => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  };

  const parseSettings = (val: any) => {
    if (!val) {
      return {
        enableTaskManagement: true,
        enableFileSharing: true,
        setAsConfidential: false,
        sendEmailNotifications: true,
      };
    }
    if (typeof val === 'string') {
      try {
        return JSON.parse(val);
      } catch {
        return {};
      }
    }
    return val;
  };

  const getCurrentActorName = () => {
    try {
      const stored = localStorage.getItem('netsec_user');
      if (stored) {
        const u = JSON.parse(stored);
        return u.name || u.username || 'Admin';
      }
    } catch {
      // fallback
    }
    return 'Admin';
  };

  const fetchProject = async () => {
    if (!id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/projects/${id}`);
      if (!res.ok) throw new Error('Project not found');
      const data = await res.json();
      setProject(data);
    } catch (err) {
      console.error('Error fetching project:', err);
      setProject(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProject();
  }, [id]);

  // Persist updates to PostgreSQL backend
  const persistProjectPatch = async (patch: Record<string, any>, toastTitle?: string, toastMsg?: string) => {
    if (!project) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Failed to save to database');
      const updated = await res.json();
      setProject(updated);
      if (toastTitle && toastMsg) {
        showGlobalToast(toastTitle, toastMsg, 'success');
      }
    } catch (err: any) {
      console.error('Update project error:', err);
      showGlobalToast('Save Error', err.message || 'Could not sync with database.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (newStatus: ProjectItem['status']) => {
    if (!canEdit || !project) return;
    const actor = getCurrentActorName();
    const currentLogs = parseJsonArray<ProjectActivity>(project.activity_log);
    const updatedLogs: ProjectActivity[] = [
      {
        id: `${Date.now()}-act`,
        action: `${actor} changed status from "${project.status}" to "${newStatus}"`,
        user: actor,
        time: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      },
      ...currentLogs,
    ];
    await persistProjectPatch(
      {
        status: newStatus,
        progress: newStatus === 'Completed' ? 100 : project.progress,
        activity_log: updatedLogs,
      },
      'Status Updated',
      `Project status updated to ${newStatus} and saved to PostgreSQL.`
    );
  };

  const handleProgressChange = async (newProg: number) => {
    if (!canEdit || !project) return;
    const clamped = Math.max(0, Math.min(100, newProg));
    await persistProjectPatch(
      {
        progress: clamped,
        status: clamped === 100 ? 'Completed' : project.status === 'Completed' ? 'In Progress' : project.status,
      },
      'Progress Saved',
      `Project progress updated to ${clamped}%.`
    );
  };

  const handleToggleTask = async (taskId: string) => {
    if (!canEdit || !project) return;
    const tasks = parseJsonArray<ProjectTask>(project.tasks);
    const updatedTasks = tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t));
    const completedCount = updatedTasks.filter((t) => t.done).length;
    const calculatedProg = updatedTasks.length > 0 ? Math.round((completedCount / updatedTasks.length) * 100) : project.progress;
    const actor = getCurrentActorName();
    const toggledTask = updatedTasks.find((t) => t.id === taskId);
    const currentLogs = parseJsonArray<ProjectActivity>(project.activity_log);
    const updatedLogs: ProjectActivity[] = [
      {
        id: `${Date.now()}-act`,
        action: `${actor} marked task "${toggledTask?.title}" as ${toggledTask?.done ? 'Completed' : 'Pending'}`,
        user: actor,
        time: 'Just now',
      },
      ...currentLogs,
    ];

    await persistProjectPatch(
      {
        tasks: updatedTasks,
        progress: calculatedProg,
        status: calculatedProg === 100 ? 'Completed' : project.status === 'Completed' ? 'In Progress' : project.status,
        activity_log: updatedLogs,
      },
      'Task Updated',
      `Task synced with PostgreSQL (Progress: ${calculatedProg}%).`
    );
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !project || !newTaskTitle.trim()) return;
    const tasks = parseJsonArray<ProjectTask>(project.tasks);
    const newTask: ProjectTask = {
      id: `${Date.now()}-t`,
      title: newTaskTitle.trim(),
      assignee: newTaskAssignee || project.project_manager || 'Himanshu Chavda',
      priority: newTaskPriority,
      dueDate: newTaskDueDate || project.due_date || new Date().toISOString().split('T')[0],
      done: false,
    };
    const updatedTasks = [newTask, ...tasks];
    const completedCount = updatedTasks.filter((t) => t.done).length;
    const calculatedProg = updatedTasks.length > 0 ? Math.round((completedCount / updatedTasks.length) * 100) : project.progress;
    const actor = getCurrentActorName();
    const currentLogs = parseJsonArray<ProjectActivity>(project.activity_log);

    await persistProjectPatch(
      {
        tasks: updatedTasks,
        progress: calculatedProg,
        activity_log: [
          {
            id: `${Date.now()}-act`,
            action: `${actor} added task "${newTask.title}"`,
            user: actor,
            time: 'Just now',
          },
          ...currentLogs,
        ],
      },
      'Task Added',
      'New task saved to PostgreSQL.'
    );
    setNewTaskTitle('');
    setNewTaskDueDate('');
    setShowAddTask(false);
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!canDelete || !project) return;
    const tasks = parseJsonArray<ProjectTask>(project.tasks);
    const updatedTasks = tasks.filter((t) => t.id !== taskId);
    const completedCount = updatedTasks.filter((t) => t.done).length;
    const calculatedProg = updatedTasks.length > 0 ? Math.round((completedCount / updatedTasks.length) * 100) : project.progress;

    await persistProjectPatch(
      {
        tasks: updatedTasks,
        progress: calculatedProg,
      },
      'Task Removed',
      'Task deleted from PostgreSQL.'
    );
  };

  const handleFileDiskPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewFileName(file.name);
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    setNewFileSize(Number(sizeMB) >= 0.1 ? `${sizeMB} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`);
    const ext = file.name.split('.').pop()?.toUpperCase() || 'FILE';
    setNewFileType(ext);
  };

  const handleAddFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !project || !newFileName.trim()) return;
    const files = parseJsonArray<ProjectFile>(project.files);
    const actor = getCurrentActorName();
    const fileEntry: ProjectFile = {
      id: `${Date.now()}-f`,
      name: newFileName.trim(),
      size: newFileSize.trim() || '1.0 MB',
      type: newFileType.trim() || 'Document',
      uploadedBy: actor,
      uploadedAt: new Date().toISOString().split('T')[0],
    };
    const currentLogs = parseJsonArray<ProjectActivity>(project.activity_log);

    await persistProjectPatch(
      {
        files: [fileEntry, ...files],
        activity_log: [
          {
            id: `${Date.now()}-act`,
            action: `${actor} attached file "${fileEntry.name}"`,
            user: actor,
            time: 'Just now',
          },
          ...currentLogs,
        ],
      },
      'File Added',
      'Document record saved to PostgreSQL.'
    );
    setNewFileName('');
    setShowAddFile(false);
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!canDelete || !project) return;
    const files = parseJsonArray<ProjectFile>(project.files);
    const updatedFiles = files.filter((f) => f.id !== fileId);
    await persistProjectPatch(
      { files: updatedFiles },
      'File Removed',
      'Document record removed from database.'
    );
  };

  const handlePostActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !activityNote.trim()) return;
    const actor = getCurrentActorName();
    const currentLogs = parseJsonArray<ProjectActivity>(project.activity_log);
    const updatedLogs: ProjectActivity[] = [
      {
        id: `${Date.now()}-act`,
        action: activityNote.trim(),
        user: actor,
        time: new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
      },
      ...currentLogs,
    ];
    await persistProjectPatch(
      { activity_log: updatedLogs },
      'Activity Posted',
      'Update saved to project timeline.'
    );
    setActivityNote('');
  };

  const handleDuplicate = async () => {
    if (!canCreate || !project) return;
    try {
      const payload = {
        title: `${project.title} (Copy)`,
        client_name: project.client_name,
        service: project.service,
        category: project.category || project.service,
        status: 'Planning',
        progress: 0,
        start_date: new Date().toISOString().split('T')[0],
        due_date: project.due_date,
        budget: project.budget,
        project_manager: project.project_manager,
        description: project.description,
        icon_bg: project.icon_bg,
        icon_type: project.icon_type,
        project_type: project.project_type,
        priority: project.priority,
        estimated_hours: project.estimated_hours,
        tags: parseJsonArray<string>(project.tags),
        team_members: parseJsonArray<TeamMember>(project.team_members),
        settings: parseSettings(project.settings),
      };
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const created = await res.json();
        showGlobalToast('Project Duplicated', `Created "${created.title}".`, 'success');
        router.push(`/projects/${created.id}`);
      }
    } catch (err) {
      console.error('Duplicate error:', err);
      showGlobalToast('Error', 'Could not duplicate project.', 'error');
    }
  };

  const handleDeleteProject = async () => {
    if (!canDelete || !project) return;
    if (!confirm(`Delete project "${project.title}" permanently?`)) return;
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showGlobalToast('Project Deleted', `"${project.title}" deleted successfully.`, 'success');
        router.push('/projects');
      }
    } catch (err) {
      console.error('Delete project error:', err);
      showGlobalToast('Error', 'Could not delete project.', 'error');
    }
  };

  const renderProjectIcon = (iconType: string, bgClass: string) => {
    let IconComp = Layers;
    switch (iconType) {
      case 'portal':
      case 'navigation':
      case 'globe':
        IconComp = Globe;
        break;
      case 'building':
        IconComp = Building2;
        break;
      case 'trophy':
        IconComp = CheckCircle2;
        break;
      case 'smartphone':
        IconComp = Smartphone;
        break;
      case 'shield':
        IconComp = Shield;
        break;
      case 'server':
        IconComp = Server;
        break;
      case 'database':
        IconComp = Database;
        break;
      case 'shopping':
        IconComp = ShoppingBag;
        break;
      default:
        IconComp = Layers;
    }
    return (
      <div className={`w-14 h-14 rounded-2xl ${bgClass || 'bg-blue-600'} flex items-center justify-center shadow-md shrink-0`}>
        <IconComp className="w-7 h-7 text-white" />
      </div>
    );
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'In Progress':
        return 'bg-blue-50 text-blue-600 border border-blue-200/60';
      case 'Completed':
        return 'bg-emerald-50 text-emerald-600 border border-emerald-200/60';
      case 'Planning':
        return 'bg-purple-50 text-purple-600 border border-purple-200/60';
      case 'On Hold':
        return 'bg-amber-50 text-amber-600 border border-amber-200/60';
      case 'Overdue':
        return 'bg-rose-50 text-rose-600 border border-rose-200/60';
      default:
        return 'bg-slate-50 text-slate-600 border border-slate-200';
    }
  };

  const getProgressColor = (status: string) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-500';
      case 'In Progress':
        return 'bg-blue-600';
      case 'Planning':
        return 'bg-purple-500';
      case 'On Hold':
        return 'bg-amber-500';
      case 'Overdue':
        return 'bg-rose-500';
      default:
        return 'bg-blue-600';
    }
  };

  const formatDateDisplay = (dateString?: string) => {
    if (!dateString) return 'Not specified';
    try {
      const d = new Date(dateString);
      if (isNaN(d.getTime())) return dateString;
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return dateString;
    }
  };

  if (loading) {
    return (
      <>
        <Header showSubheader={false} />
        <main className="p-4 sm:p-6 lg:p-8 max-w-[1720px] w-full mx-auto font-sans">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-16 text-center space-y-3">
            <div className="inline-block animate-spin rounded-full h-9 w-9 border-4 border-blue-600 border-t-transparent"></div>
            <p className="text-xs font-semibold text-slate-500">Loading project details from database...</p>
          </div>
        </main>
      </>
    );
  }

  if (!project) {
    return (
      <>
        <Header showSubheader={false} />
        <main className="p-4 sm:p-6 lg:p-8 max-w-[1720px] w-full mx-auto font-sans">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-16 text-center space-y-4">
            <Folder className="w-12 h-12 mx-auto text-slate-300" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">Project Not Found</h2>
              <p className="text-xs text-slate-500 mt-1">The requested project does not exist or has been removed.</p>
            </div>
            <Link
              href="/projects"
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Projects</span>
            </Link>
          </div>
        </main>
      </>
    );
  }

  const teamList = parseJsonArray<TeamMember>(project.team_members);
  const tagList = parseJsonArray<string>(project.tags);
  const taskList = parseJsonArray<ProjectTask>(project.tasks);
  const fileList = parseJsonArray<ProjectFile>(project.files);
  const activityList = parseJsonArray<ProjectActivity>(project.activity_log);
  const settings = parseSettings(project.settings);

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto font-sans">
        {/* View-Only Banner */}
        {isViewOnly && (
          <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-amber-900 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>View-Only Mode: Your role has read-only permission. Editing or deleting project data is restricted.</span>
            </div>
            <span className="self-start sm:self-auto px-2 py-0.5 rounded bg-amber-200 text-amber-900 text-[10px] font-extrabold uppercase">Read Only</span>
          </div>
        )}

        {/* Top Breadcrumb & Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/projects"
              className="w-10 h-10 rounded-full bg-white border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600 transition-colors shadow-2xs"
              title="Back to Projects Table"
            >
              <ArrowLeft className="w-4 h-4 text-blue-600" />
            </Link>
            <div>
              <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
                <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
                <span>&gt;</span>
                <Link href="/projects" className="hover:text-blue-600 transition-colors">Projects</Link>
                <span>&gt;</span>
                <span className="text-slate-700 font-semibold">{project.project_code}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
                {project.title}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <select
                value={project.status}
                disabled={saving}
                onChange={(e) => handleStatusChange(e.target.value as ProjectItem['status'])}
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs cursor-pointer"
                title="Change Status"
              >
                <option value="Planning">Planning</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="On Hold">On Hold</option>
                <option value="Overdue">Overdue</option>
              </select>
            )}

            {canCreate && (
              <button
                type="button"
                onClick={handleDuplicate}
                className="p-2 rounded-xl text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer shadow-2xs"
                title="Duplicate Project"
              >
                <Copy className="w-4 h-4" />
              </button>
            )}

            {canEdit && (
              <Link
                href={`/projects/${project.id}/edit`}
                className="p-2 rounded-xl text-blue-600 bg-blue-50/80 hover:bg-blue-100 border border-blue-200/60 transition-colors cursor-pointer shadow-2xs"
                title="Edit Project"
              >
                <Edit2 className="w-4 h-4" />
              </Link>
            )}

            {canDelete && (
              <button
                type="button"
                onClick={handleDeleteProject}
                className="p-2 rounded-xl text-rose-600 bg-rose-50/80 hover:bg-rose-100 border border-rose-200/60 transition-colors cursor-pointer shadow-2xs"
                title="Delete Project"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Hero Project Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4">
              {renderProjectIcon(project.icon_type, project.icon_bg)}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-bold bg-slate-100 text-slate-700">
                    {project.project_code}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getStatusBadge(project.status)}`}>
                    {project.status}
                  </span>
                  {project.priority && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/60">
                      {project.priority} Priority
                    </span>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200/60">
                    {project.project_type || 'External (Client)'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
                  {project.description || 'No detailed description provided for this project.'}
                </p>
              </div>
            </div>

            {/* Interactive Progress Meter */}
            <div className="min-w-[240px] lg:w-72 bg-slate-50/80 border border-slate-100 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">Completion Progress</span>
                <span className="font-bold text-slate-900">{project.progress}%</span>
              </div>
              <div className="w-full bg-slate-200/80 rounded-full h-2.5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${getProgressColor(project.status)}`}
                  style={{ width: `${project.progress}%` }}
                />
              </div>
              {canEdit && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={saving || project.progress <= 0}
                    onClick={() => handleProgressChange(project.progress - 10)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    -10%
                  </button>
                  <button
                    type="button"
                    disabled={saving || project.progress >= 100}
                    onClick={() => handleProgressChange(project.progress + 10)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    +10%
                  </button>
                  <button
                    type="button"
                    disabled={saving || project.progress === 100}
                    onClick={() => handleProgressChange(100)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-bold hover:bg-emerald-100 disabled:opacity-40 cursor-pointer"
                  >
                    Mark 100%
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Key Metadata Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 border-t border-slate-100 text-xs">
            <div className="space-y-1">
              <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" /> Client
              </span>
              <p className="font-bold text-slate-800">{project.client_name || 'Internal'}</p>
            </div>
            <div className="space-y-1">
              <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" /> Service
              </span>
              <p className="font-bold text-blue-600">{project.service || project.category}</p>
            </div>
            <div className="space-y-1">
              <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Project Manager
              </span>
              <p className="font-bold text-slate-800">{project.project_manager || 'Himanshu Chavda'}</p>
            </div>
            <div className="space-y-1">
              <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> Start Date
              </span>
              <p className="font-bold text-slate-800">{formatDateDisplay(project.start_date)}</p>
            </div>
            <div className="space-y-1">
              <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Due Date
              </span>
              <p className="font-bold text-slate-800">{formatDateDisplay(project.due_date)}</p>
            </div>
            <div className="space-y-1">
              <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5" /> Budget / Hours
              </span>
              <p className="font-bold text-slate-800 font-mono">
                {project.budget || '₹2,50,000'} <span className="text-slate-400 font-sans font-normal">({project.estimated_hours || '160'}h)</span>
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-6 border-b border-slate-200 text-xs sm:text-sm font-semibold overflow-x-auto no-scrollbar">
          {[
            { id: 'Overview', label: 'Overview & Team' },
            { id: 'Tasks', label: `Tasks & Milestones (${taskList.length})` },
            { id: 'Files', label: `Files & Deliverables (${fileList.length})` },
            { id: 'Timeline', label: `Timeline & Activity (${activityList.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`pb-3 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW & TEAM */}
        {activeTab === 'Overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-6">
              {/* Tags & Configuration */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-blue-600" />
                  Tags &amp; Workspace Settings
                </h3>

                <div className="flex flex-wrap gap-2">
                  {tagList.length > 0 ? (
                    tagList.map((tag, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 bg-blue-50 text-blue-700 border border-blue-200/60 rounded-lg text-xs font-semibold"
                      >
                        {tag}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400">No tags assigned.</span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                  {[
                    { label: 'Task Management', enabled: settings.enableTaskManagement !== false },
                    { label: 'File Sharing', enabled: settings.enableFileSharing !== false },
                    { label: 'Confidential Mode', enabled: !!settings.setAsConfidential },
                    { label: 'Email Notifications', enabled: settings.sendEmailNotifications !== false },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"
                    >
                      <span className="font-semibold text-slate-700">{s.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          s.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {s.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" />
                  Assigned Team Members ({teamList.length})
                </h3>
                {canEdit && (
                  <Link
                    href={`/projects/${project.id}/edit`}
                    className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors"
                    title="Manage Team"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>

              <div className="space-y-2.5">
                {teamList.length > 0 ? (
                  teamList.map((m, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/60"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={m.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${m.name}`}
                          alt={m.name}
                          className="w-9 h-9 rounded-full object-cover border border-white shadow-2xs"
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900">{m.name}</p>
                          <p className="text-[11px] text-slate-500">{m.role || 'Project Specialist'}</p>
                        </div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                        Active
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 py-4 text-center">No extra team members assigned besides {project.project_manager}.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TASKS & MILESTONES */}
        {activeTab === 'Tasks' && (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Project Tasks &amp; Deliverables</h3>
                <p className="text-xs text-slate-500">All task updates sync directly with PostgreSQL and recalculate progress.</p>
              </div>

              {canEdit && (
                <button
                  type="button"
                  onClick={() => setShowAddTask(!showAddTask)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Task</span>
                </button>
              )}
            </div>

            {showAddTask && canEdit && (
              <form onSubmit={handleAddTask} className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
                <div className="md:col-span-5">
                  <input
                    type="text"
                    required
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Enter task title..."
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="md:col-span-3">
                  <input
                    type="text"
                    value={newTaskAssignee}
                    onChange={(e) => setNewTaskAssignee(e.target.value)}
                    placeholder="Assignee name"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="md:col-span-2">
                  <select
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value as any)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div className="md:col-span-2 flex gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-3 px-4 w-10">Done</th>
                    <th className="py-3 px-4">Task Title</th>
                    <th className="py-3 px-4">Assignee</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Due Date</th>
                    {canDelete && <th className="py-3 px-4 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {taskList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        No tasks recorded for this project yet.
                      </td>
                    </tr>
                  ) : (
                    taskList.map((task) => (
                      <tr key={task.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            disabled={!canEdit || saving}
                            onClick={() => handleToggleTask(task.id)}
                            className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors ${
                              task.done
                                ? 'bg-emerald-500 text-white'
                                : 'border border-slate-300 bg-white hover:border-blue-500'
                            } ${!canEdit ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                          >
                            {task.done && <Check className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                        <td className={`py-3.5 px-4 font-semibold ${task.done ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                          {task.title}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{task.assignee || 'Unassigned'}</td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              task.priority === 'High'
                                ? 'bg-rose-50 text-rose-600'
                                : task.priority === 'Low'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {task.priority || 'Medium'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">{formatDateDisplay(task.dueDate)}</td>
                        {canDelete && (
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(task.id)}
                              className="p-1.5 rounded-lg text-rose-600 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                              title="Delete Task"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: FILES & DELIVERABLES */}
        {activeTab === 'Files' && (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Project Files &amp; Documentation</h3>
                <p className="text-xs text-slate-500">Specifications, SOWs, architecture diagrams, and deliverables stored in PostgreSQL.</p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setShowAddFile(!showAddFile)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Attach File</span>
                </button>
              )}
            </div>

            {showAddFile && canEdit && (
              <form onSubmit={handleAddFile} className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-center">
                <div className="md:col-span-4">
                  <input
                    type="text"
                    required
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="Document filename (e.g. Audit_Report.pdf)"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="md:col-span-3">
                  <input
                    type="file"
                    onChange={handleFileDiskPick}
                    className="w-full text-[11px] text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  />
                </div>
                <div className="md:col-span-3">
                  <input
                    type="text"
                    value={newFileSize}
                    onChange={(e) => setNewFileSize(e.target.value)}
                    placeholder="Size (e.g. 2.4 MB)"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2 flex">
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl cursor-pointer"
                  >
                    Save File
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-3 px-4">File Name</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Size</th>
                    <th className="py-3 px-4">Uploaded By</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fileList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        No documents attached to this project yet.
                      </td>
                    </tr>
                  ) : (
                    fileList.map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-slate-800 flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                            <FileText className="w-4 h-4" />
                          </div>
                          <span>{f.name}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {f.type || 'PDF'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600">{f.size}</td>
                        <td className="py-3.5 px-4 text-slate-600">{f.uploadedBy || 'Admin'}</td>
                        <td className="py-3.5 px-4 text-slate-500">{formatDateDisplay(f.uploadedAt)}</td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => showGlobalToast('Download Started', `Downloading "${f.name}"...`, 'info')}
                              className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                              title="Download File"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteFile(f.id)}
                                className="p-1.5 rounded-lg text-rose-600 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                                title="Delete File"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: TIMELINE & ACTIVITY */}
        {activeTab === 'Timeline' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
              <h3 className="text-sm font-bold text-slate-900">Delivery Milestones Timeline</h3>
              <div className="space-y-5 pl-3 border-l-2 border-slate-100 text-xs">
                <div className="relative pl-4">
                  <span className="absolute -left-[21px] top-0.5 w-3 h-3 rounded-full bg-emerald-500 ring-4 ring-white" />
                  <p className="font-bold text-slate-900">Sprint Kickoff &amp; Scope Sign-Off</p>
                  <p className="text-slate-500 mt-0.5">{formatDateDisplay(project.start_date)}</p>
                </div>
                <div className="relative pl-4">
                  <span className="absolute -left-[21px] top-0.5 w-3 h-3 rounded-full bg-blue-600 ring-4 ring-white" />
                  <p className="font-bold text-slate-900">Execution &amp; QA Verification ({project.progress}%)</p>
                  <p className="text-slate-500 mt-0.5">Status: {project.status}</p>
                </div>
                <div className="relative pl-4">
                  <span className={`absolute -left-[21px] top-0.5 w-3 h-3 rounded-full ring-4 ring-white ${project.progress === 100 ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  <p className="font-bold text-slate-900">Final Delivery &amp; Client Handover</p>
                  <p className="text-slate-500 mt-0.5">{formatDateDisplay(project.due_date)}</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-600" />
                Project Activity Log
              </h3>

              {canEdit && (
                <form onSubmit={handlePostActivity} className="flex gap-2">
                  <input
                    type="text"
                    value={activityNote}
                    onChange={(e) => setActivityNote(e.target.value)}
                    placeholder="Add a progress update or note to the database..."
                    className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:bg-white focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={saving || !activityNote.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Post</span>
                  </button>
                </form>
              )}

              <div className="space-y-2.5 text-xs">
                {activityList.length === 0 ? (
                  <p className="text-slate-400 text-center py-6">No activity logs recorded yet.</p>
                ) : (
                  activityList.map((act) => (
                    <div key={act.id} className="p-3 rounded-xl bg-slate-50/70 border border-slate-100 flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-800">{act.action}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">{act.user || 'System'}</p>
                      </div>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">{act.time}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
