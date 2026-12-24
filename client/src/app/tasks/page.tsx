'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import {
  LayoutDashboard,
  List,
  Kanban,
  Calendar as CalendarIcon,
  GanttChart,
  Users,
  Layers,
  Repeat,
  FileCode2,
  BarChart3,
  Settings,
  Plus,
  Search,
  Download,
  Bookmark,
  RefreshCw,
  CheckSquare,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Zap,
} from 'lucide-react';
import { apiJson, downloadWithAuth } from '@/lib/api';
import NexusKpiCard from '@/components/NexusKpiCard';
import TaskModal from '@/components/tasks/TaskModal';
import TaskDrawer from '@/components/tasks/TaskDrawer';
import {
  OverviewView,
  ListView,
  BoardView,
  CalendarView,
  TimelineView,
  WorkloadView,
  TemplatesView,
  ReportsView,
  SettingsView,
} from '@/components/tasks/TaskViews';
import {
  PRIORITIES,
  TaskMetaResponse,
  TaskRecord,
  ViewMode,
} from '@/components/tasks/types';

const VIEW_TABS: Array<{ id: ViewMode; label: string; icon: React.ElementType }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'list', label: 'List', icon: List },
  { id: 'board', label: 'Board', icon: Kanban },
  { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
  { id: 'timeline', label: 'Timeline / Gantt', icon: GanttChart },
  { id: 'workload', label: 'Workload', icon: Users },
  { id: 'backlog', label: 'Backlog', icon: Layers },
  { id: 'recurring', label: 'Recurring', icon: Repeat },
  { id: 'templates', label: 'Templates', icon: FileCode2 },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function TasksWorkspaceInner() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialView = (searchParams.get('view') as ViewMode) || 'list';
  const initialScope = (searchParams.get('scope') as 'all' | 'mine') || 'all';

  const [view, setView] = useState<ViewMode>(initialView);
  const [scope, setScope] = useState<'all' | 'mine'>(initialScope);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [meta, setMeta] = useState<TaskMetaResponse | null>(null);
  const [projects, setProjects] = useState<Array<{ id: number; title: string }>>([]);
  const [members, setMembers] = useState<Array<{ id: number; name: string }>>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [projectFilter, setProjectFilter] = useState('All');
  const [labelFilter, setLabelFilter] = useState('All');
  const [sortBy, setSortBy] = useState('position');

  // Selection & modals
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createDefaultStatus, setCreateDefaultStatus] = useState<string>('OPEN');
  const [saveViewName, setSaveViewName] = useState('');
  const [showSaveView, setShowSaveView] = useState(false);

  useEffect(() => {
    const v = searchParams.get('view') as ViewMode;
    const sc = searchParams.get('scope') as 'all' | 'mine';
    if (v && VIEW_TABS.some((t) => t.id === v)) setView(v);
    if (sc === 'mine' || sc === 'all') setScope(sc);
  }, [searchParams]);

  const loadMeta = useCallback(async () => {
    try {
      const m = await apiJson<TaskMetaResponse>('/api/tasks/meta');
      setMeta(m);
    } catch (_) {}
  }, []);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (scope === 'mine') params.set('mine', 'true');
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (priorityFilter !== 'All') params.set('priority', priorityFilter);
      if (projectFilter !== 'All') params.set('project_id', projectFilter);
      if (labelFilter !== 'All') params.set('label', labelFilter);
      if (search.trim()) params.set('search', search.trim());
      if (sortBy) params.set('sort', sortBy);
      if (view === 'backlog') params.set('backlog', 'true');
      if (view === 'recurring') params.set('recurring', 'true');

      const data = await apiJson<TaskRecord[]>(`/api/tasks?${params.toString()}`);
      setTasks(Array.isArray(data) ? data : []);
    } catch (err: any) {
      showGlobalToast('Load Error', err.message || 'Failed to fetch tasks', 'error');
    } finally {
      setLoading(false);
    }
  }, [scope, statusFilter, priorityFilter, projectFilter, labelFilter, search, sortBy, view]);

  useEffect(() => {
    loadMeta();
    apiJson('/api/projects')
      .then((res) => setProjects(Array.isArray(res) ? res.map((p: any) => ({ id: p.id, title: p.title })) : []))
      .catch(() => {});
    apiJson('/api/team')
      .then((res) => setMembers(Array.isArray(res) ? res.map((m: any) => ({ id: m.id, name: m.name })) : []))
      .catch(() => {});
  }, [loadMeta]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const switchView = (next: ViewMode) => {
    setView(next);
    setSelectedIds([]);
    const p = new URLSearchParams(searchParams.toString());
    p.set('view', next);
    p.set('scope', scope);
    router.replace(`/tasks?${p.toString()}`, { scroll: false });
  };

  const switchScope = (next: 'all' | 'mine') => {
    setScope(next);
    const p = new URLSearchParams(searchParams.toString());
    p.set('view', view);
    p.set('scope', next);
    router.replace(`/tasks?${p.toString()}`, { scroll: false });
  };

  const handleInlineUpdate = async (id: number, patch: Record<string, any>) => {
    // Optimistic update
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    try {
      await apiJson(`/api/tasks/${id}`, { method: 'PUT', body: JSON.stringify(patch) });
      loadTasks();
      loadMeta();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to update task', 'error');
      loadTasks();
    }
  };

  const handleMoveTask = async (taskId: number, newStatus: string) => {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: newStatus, progress: newStatus === 'COMPLETED' ? 100 : t.progress } : t)));
    try {
      await apiJson(`/api/tasks/${taskId}/position`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus, position: 0 }),
      });
      loadMeta();
      showGlobalToast('Status Updated', `Moved task to ${newStatus}`, 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to move task', 'error');
      loadTasks();
    }
  };

  const handleBulkAction = async (action: string, value?: string) => {
    if (!selectedIds.length) return;
    if (action === 'delete' && !confirm(`Delete ${selectedIds.length} selected task(s)?`)) return;
    try {
      await apiJson('/api/tasks/bulk', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedIds, action, value }),
      });
      setSelectedIds([]);
      loadTasks();
      loadMeta();
      showGlobalToast('Bulk Update', `Updated ${selectedIds.length} task(s)`, 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Bulk action failed', 'error');
    }
  };

  const handleSaveView = async () => {
    if (!saveViewName.trim()) return;
    try {
      await apiJson('/api/tasks/config/saved-views', {
        method: 'POST',
        body: JSON.stringify({
          name: saveViewName.trim(),
          view_mode: view,
          filters: { statusFilter, priorityFilter, projectFilter, labelFilter, search, sortBy },
        }),
      });
      setSaveViewName('');
      setShowSaveView(false);
      loadMeta();
      showGlobalToast('View Saved', 'Saved view added to quick presets', 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to save view', 'error');
    }
  };

  const applySavedView = (sv: any) => {
    if (sv.view_mode) setView(sv.view_mode);
    const f = sv.filters || {};
    setStatusFilter(f.statusFilter || 'All');
    setPriorityFilter(f.priorityFilter || 'All');
    setProjectFilter(f.projectFilter || 'All');
    setLabelFilter(f.labelFilter || 'All');
    setSearch(f.search || '');
    setSortBy(f.sortBy || 'position');
  };

  const statuses = meta?.statuses || [];
  const labels = meta?.labels || [];
  const customFields = meta?.customFields || [];
  const templates = meta?.templates || [];
  const savedViews = meta?.savedViews || [];
  const settings = meta?.settings || {
    require_approval_on_complete: false,
    auto_assign_enabled: false,
    notify_on_assign: true,
    notify_on_status_change: true,
    notify_on_comment: true,
    notify_on_overdue: true,
    default_priority: 'NORMAL',
    default_status: 'OPEN',
  };

  const overdueCount = meta?.summary?.overdue ?? 0;
  const completedCount = meta?.summary?.completed ?? 0;
  const inProgressCount = meta?.summary?.in_progress ?? 0;
  const totalCount = meta?.summary?.total ?? tasks.length;
  const activeBacklogCount = meta?.summary?.backlog ?? 0;

  return (
    <>
      <Header title="Task Management" subtitle="Enterprise Workspace" />

      <main className="p-4 sm:p-6 lg:p-7 space-y-5 w-full mx-auto">
        {/* Top Heading */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#101526] tracking-tight">
              {scope === 'mine' ? 'My Tasks' : 'Task Management Workspace'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Scope Toggle */}
            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/80 text-xs font-semibold">
              <button
                onClick={() => switchScope('all')}
                className={`px-3 py-1.5 rounded-lg transition-all ${scope === 'all' ? 'bg-white text-[#101526] shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
              >
                All / Team
              </button>
              <button
                onClick={() => switchScope('mine')}
                className={`px-3 py-1.5 rounded-lg transition-all ${scope === 'mine' ? 'bg-white text-[#101526] shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
              >
                My Tasks
              </button>
            </div>

            <button
              onClick={() => downloadWithAuth('/api/tasks/export/csv', 'netsec-tasks.csv')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>

            <button
              onClick={() => {
                loadTasks();
                loadMeta();
              }}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {scope !== 'mine' && (
              <button
                onClick={() => router.push('/team/assign-task')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white text-xs font-bold shadow-sm transition-all"
              >
                <Plus className="w-4 h-4" /> Assign Task
              </button>
            )}
          </div>
        </div>

        {/* KPI Cards — hidden in focused My Tasks view */}
        {scope !== 'mine' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <NexusKpiCard
            label="Total Tasks"
            value={totalCount}
            subtitle="All active records"
            icon={CheckSquare}
            variant="plum"
            badgeLabel="Table"
            onClick={() => switchView('list')}
          />
          <NexusKpiCard
            label="Completed"
            value={completedCount}
            subtitle="Closed & verified"
            icon={CheckCircle2}
            variant="emerald"
            badgeLabel="Table"
            onClick={() => {
              setStatusFilter('COMPLETED');
              switchView('list');
            }}
          />
          <NexusKpiCard
            label="In Progress"
            value={inProgressCount}
            subtitle="Active execution"
            icon={Clock}
            variant="blue"
            badgeLabel="Table"
            onClick={() => switchView('board')}
          />
          <NexusKpiCard
            label="Overdue"
            value={overdueCount}
            subtitle="Past due date"
            icon={AlertTriangle}
            variant="red"
            badgeLabel="Table"
            onClick={() => {
              setSortBy('due_asc');
              switchView('list');
            }}
          />
          <NexusKpiCard
            label="Backlog"
            value={activeBacklogCount}
            subtitle="Queued items"
            icon={Zap}
            variant="orange"
            badgeLabel="Table"
            onClick={() => switchView('backlog')}
          />
          </div>
        )}

        {/* Multi-View Switcher Tabs — hidden in focused My Tasks view */}
        {scope !== 'mine' && (
          <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-slate-200">
            {VIEW_TABS.map((t) => {
              const Icon = t.icon;
              const active = view === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => switchView(t.id)}
                  className={`px-3 py-2 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border-b-2 transition-all ${
                    active
                      ? 'border-[#7157DB] text-[#7157DB]'
                      : 'border-transparent text-slate-500 hover:text-[#101526]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Filter Bar (shown on task data views) */}
        {scope !== 'mine' && !['templates', 'reports', 'settings'].includes(view) && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-wrap items-center gap-2.5 shadow-2xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by code, title, project, assignee..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#7157DB]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 font-medium text-slate-700"
            >
              <option value="All">All Statuses</option>
              {statuses.map((s) => (
                <option key={s.status_key} value={s.status_key}>{s.label}</option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 font-medium text-slate-700"
            >
              <option value="All">All Priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 font-medium text-slate-700 max-w-[170px]"
            >
              <option value="All">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={String(p.id)}>{p.title}</option>
              ))}
            </select>

            <select
              value={labelFilter}
              onChange={(e) => setLabelFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 font-medium text-slate-700"
            >
              <option value="All">All Labels</option>
              {labels.map((l) => (
                <option key={l.id} value={l.name}>{l.name}</option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 font-medium text-slate-700"
            >
              <option value="position">Sort: Manual</option>
              <option value="due_asc">Due Date ↑</option>
              <option value="due_desc">Due Date ↓</option>
              <option value="priority">Priority</option>
              <option value="created_desc">Newest</option>
              <option value="progress_desc">Progress %</option>
            </select>

            <button
              onClick={() => setShowSaveView(!showSaveView)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
            >
              <Bookmark className="w-3.5 h-3.5 text-[#7157DB]" /> Save View
            </button>

            {savedViews.length > 0 && (
              <div className="w-full flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 mr-1">Saved:</span>
                {savedViews.map((sv) => (
                  <button
                    key={sv.id}
                    onClick={() => applySavedView(sv)}
                    className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-purple-50 text-[#7157DB] hover:bg-purple-100 border border-purple-200/60"
                  >
                    {sv.name}
                  </button>
                ))}
              </div>
            )}

            {showSaveView && (
              <div className="w-full flex items-center gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={saveViewName}
                  onChange={(e) => setSaveViewName(e.target.value)}
                  placeholder="Saved view name (e.g., My Urgent Security Tasks)"
                  className="flex-1 max-w-sm px-3 py-1.5 text-xs rounded-lg border border-slate-200"
                />
                <button
                  onClick={handleSaveView}
                  className="px-3 py-1.5 rounded-lg bg-[#7157DB] text-white text-xs font-bold"
                >
                  Save
                </button>
              </div>
            )}
          </div>
        )}

        {/* Active View Content */}
        {loading && !['templates', 'reports', 'settings'].includes(view) && tasks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center text-sm text-slate-400">
            Loading NEXUS tasks from PostgreSQL...
          </div>
        ) : (
          <>
            {view === 'overview' && (
              <OverviewView
                tasks={tasks}
                statuses={statuses}
                meta={meta}
                onSelectTask={setActiveTaskId}
                onSwitchView={switchView}
                onOpenCreate={() => setShowCreateModal(true)}
              />
            )}
            {(view === 'list' || view === 'backlog' || view === 'recurring') && (
              <ListView
                tasks={tasks}
                statuses={statuses}
                selectedIds={selectedIds}
                onToggleSelect={(id) =>
                  setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
                }
                onSelectAll={(checked) => setSelectedIds(checked ? tasks.map((t) => t.id) : [])}
                onSelectTask={setActiveTaskId}
                onInlineUpdate={handleInlineUpdate}
                onBulkAction={handleBulkAction}
                isBacklogMode={view === 'backlog'}
              />
            )}
            {view === 'board' && (
              <BoardView
                tasks={tasks}
                statuses={statuses}
                onSelectTask={setActiveTaskId}
                onMoveTask={handleMoveTask}
                onQuickCreate={(st) => {
                  setCreateDefaultStatus(st);
                  setShowCreateModal(true);
                }}
              />
            )}
            {view === 'calendar' && (
              <CalendarView tasks={tasks} statuses={statuses} onSelectTask={setActiveTaskId} />
            )}
            {view === 'timeline' && (
              <TimelineView tasks={tasks} statuses={statuses} onSelectTask={setActiveTaskId} />
            )}
            {view === 'workload' && <WorkloadView tasks={tasks} />}
            {view === 'templates' && (
              <TemplatesView
                templates={templates}
                onRefresh={loadMeta}
                onTaskCreated={() => {
                  loadTasks();
                  loadMeta();
                  switchView('list');
                }}
              />
            )}
            {view === 'reports' && <ReportsView />}
            {view === 'settings' && (
              <SettingsView
                statuses={statuses}
                labels={labels}
                customFields={customFields}
                settings={settings}
                onRefresh={loadMeta}
              />
            )}
          </>
        )}
      </main>

      <TaskModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreated={() => {
          loadTasks();
          loadMeta();
        }}
        statuses={statuses}
        labels={labels}
        customFields={customFields}
        projects={projects}
        members={members}
        defaultBacklog={view === 'backlog'}
        defaultStatus={createDefaultStatus}
      />

      <TaskDrawer
        taskId={activeTaskId}
        onClose={() => setActiveTaskId(null)}
        onUpdated={() => {
          loadTasks();
          loadMeta();
        }}
        statuses={statuses}
        labels={labels}
        projects={projects}
        members={members}
      />
    </>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-slate-400">Loading Task Workspace...</div>}>
      <TasksWorkspaceInner />
    </Suspense>
  );
}
