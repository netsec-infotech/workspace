'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  CheckSquare,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FolderKanban,
  Users,
  Building2,
  DollarSign,
  CreditCard,
  Receipt,
  TrendingUp,
  Bell,
  Eye,
  EyeOff,
  RotateCcw,
  Save,
  Settings2,
  X,
  UserPlus,
  ShieldCheck,
} from 'lucide-react';
import { apiJson } from '@/lib/api';
import { showGlobalToast } from '@/components/Header';
import UserAvatar from '@/components/UserAvatar';
import { checkModulePermission } from '@/utils/rbac';
import {
  EngineWelcomeBanner,
  EngineWidgetShell,
  EngineKpiCard,
  EngineDonutChart,
  EngineBarChart,
  EngineQuickActions,
  EngineAnnouncementsList,
  EngineActivityList,
  formatINR,
} from './WidgetLibrary';
import type { DashboardPayload } from './types';

function isFullWidthWidget(id: string) {
  return ['quick_actions', 'my_tasks_kpis', 'team_kpis', 'projects_kpis', 'hr_kpis', 'finance_kpis', 'sales_kpis'].includes(id);
}

export default function DashboardEngine() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState('month');

  // Customization state
  const [customizing, setCustomizing] = useState(false);
  const [order, setOrder] = useState<string[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Admin role config modal
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [roleConfigs, setRoleConfigs] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [selectedRoleKey, setSelectedRoleKey] = useState('employee');
  const [roleHiddenDraft, setRoleHiddenDraft] = useState<string[]>([]);

  const loadDashboard = useCallback(async (selectedRange = range) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<DashboardPayload>(`/api/dashboard/data?range=${encodeURIComponent(selectedRange)}`);
      setData(res);
      setOrder(res.config.orderedIds || []);
      setHidden(res.config.hiddenIds || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadDashboard(range);
    const onAuthChange = () => loadDashboard(range);
    window.addEventListener('netsec-auth-change', onAuthChange);
    return () => window.removeEventListener('netsec-auth-change', onAuthChange);
  }, [range, loadDashboard]);

  const handleToggleWidget = (id: string) => {
    setHidden((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    setOrder((prev) => {
      const next = [...prev];
      const fromIdx = next.indexOf(dragId);
      const toIdx = next.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      next.splice(fromIdx, 1);
      next.splice(toIdx, 0, dragId);
      return next;
    });
    setDragId(null);
  };

  const handleSavePrefs = async () => {
    setSaving(true);
    try {
      await apiJson('/api/dashboard/preferences', {
        method: 'PUT',
        body: JSON.stringify({ widget_order: order, hidden_widgets: hidden, default_range: range }),
      });
      setCustomizing(false);
      showGlobalToast('Layout Saved', 'Your personal dashboard layout has been saved.', 'success');
      await loadDashboard(range);
    } catch (err: any) {
      showGlobalToast('Save Failed', err?.message || 'Could not save preferences.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPrefs = async () => {
    setSaving(true);
    try {
      const res = await apiJson('/api/dashboard/preferences', { method: 'DELETE' });
      setOrder(res.config.orderedIds || []);
      setHidden(res.config.hiddenIds || []);
      showGlobalToast('Reset Complete', 'Dashboard restored to your role default.', 'info');
    } catch (err: any) {
      showGlobalToast('Reset Failed', err?.message || 'Could not reset preferences.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openRoleConfigModal = async () => {
    try {
      const res = await apiJson('/api/dashboard/role-configs');
      setRoleConfigs(res.roles || []);
      setCatalog(res.catalog || []);
      const first = (res.roles || []).find((r: any) => r.key === selectedRoleKey) || res.roles?.[0];
      if (first) {
        setSelectedRoleKey(first.key);
        setRoleHiddenDraft(first.saved?.hidden_widgets || []);
      }
      setShowRoleModal(true);
    } catch (err: any) {
      showGlobalToast('Access Denied', err?.message || 'Admin access required.', 'error');
    }
  };

  const handleSaveRoleDefault = async () => {
    try {
      const existing = roleConfigs.find((r) => r.key === selectedRoleKey);
      const layoutOrder = existing?.saved?.widget_order || existing?.defaultLayout || [];
      await apiJson(`/api/dashboard/role-configs/${selectedRoleKey}`, {
        method: 'PUT',
        body: JSON.stringify({
          widget_order: layoutOrder,
          hidden_widgets: roleHiddenDraft,
          default_range: range,
        }),
      });
      setShowRoleModal(false);
      showGlobalToast('Role Default Saved', `Default dashboard updated for ${existing?.label || selectedRoleKey}.`, 'success');
      await loadDashboard(range);
    } catch (err: any) {
      showGlobalToast('Save Failed', err?.message || 'Could not save role configuration.', 'error');
    }
  };

  if (loading && !data) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center text-sm text-slate-400">
        Loading your personalized role-based dashboard...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-2">
        <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
        <p className="text-xs font-semibold text-rose-600">{error || 'Unable to load dashboard.'}</p>
        <button
          type="button"
          onClick={() => loadDashboard(range)}
          className="px-4 py-2 bg-[#0d52b9] text-white rounded-xl text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const w = data.widgets;
  const isAdminRole = checkModulePermission('users_roles').edit;

  const renderWidget = (id: string) => {
    const commonShell = {
      draggable: customizing,
      onDragStart: () => setDragId(id),
      onDragOver: (e: React.DragEvent) => e.preventDefault(),
      onDrop: () => handleDrop(id),
    };

    switch (id) {
      case 'quick_actions':
        return w.quickActions ? (
          <EngineWidgetShell key={id} title="Quick Actions" subtitle="Jump straight to your permitted workspaces" {...commonShell}>
            <EngineQuickActions actions={w.quickActions} />
          </EngineWidgetShell>
        ) : null;

      case 'my_tasks_kpis':
        return w.myTasks ? (
          <EngineWidgetShell key={id} title="My Task Overview" subtitle="Live personal workload" actionHref="/tasks?scope=mine&view=list" actionLabel="Open My Tasks" {...commonShell}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <EngineKpiCard label="Total Assigned" value={w.myTasks.total} subtitle={`${w.myTasks.completionPct}% completed`} icon={CheckSquare} href="/tasks?scope=mine&view=list" />
              <EngineKpiCard label="Completed" value={w.myTasks.completed} icon={CheckCircle2} accentClass="bg-emerald-50 text-emerald-600" href="/tasks?scope=mine&view=list" />
              <EngineKpiCard label="In Review" value={w.myTasks.inReview} subtitle={w.myTasks.rejected > 0 ? `${w.myTasks.rejected} rejected` : undefined} icon={Clock} accentClass="bg-amber-50 text-amber-600" href="/tasks?scope=mine&view=list" />
              <EngineKpiCard label="Overdue" value={w.myTasks.overdue} icon={AlertTriangle} accentClass="bg-rose-50 text-rose-600" href="/tasks?scope=mine&view=list" />
            </div>
          </EngineWidgetShell>
        ) : null;

      case 'task_status_chart':
        return w.myTasks ? (
          <EngineWidgetShell key={id} title="Task Status Distribution" subtitle="Your tasks grouped by stage" {...commonShell}>
            <EngineDonutChart data={w.myTasks.statusChart} emptyLabel="No tasks in this date range" />
          </EngineWidgetShell>
        ) : null;

      case 'task_progress_bars':
        return w.myTasks ? (
          <EngineWidgetShell key={id} title="Work & Subtask Progress" subtitle="Calculated live from tasks & checklists" {...commonShell}>
            <div className="space-y-4">
              {w.myTasks.progressBars.map((b) => (
                <div key={b.label} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-700">{b.label}</span>
                    <span className="font-bold text-slate-900">{b.done}/{b.total} ({b.pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#00194b] to-[#0d52b9]" style={{ width: `${b.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </EngineWidgetShell>
        ) : null;

      case 'upcoming_deadlines':
        return w.myTasks ? (
          <EngineWidgetShell key={id} title="Upcoming Deadlines" subtitle="Next due tasks" actionHref="/tasks?scope=mine&view=list" actionLabel="View All" {...commonShell}>
            {w.myTasks.deadlines.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No upcoming deadlines.</p>
            ) : (
              <div className="space-y-2">
                {w.myTasks.deadlines.map((t: any) => (
                  <Link key={t.id} href={`/tasks/${t.id}/review`} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-100 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{t.title}</p>
                      <p className="text-[10px] text-slate-500">{t.status} • {t.priority}</p>
                    </div>
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md shrink-0">
                      {String(t.due_date).slice(0, 10)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </EngineWidgetShell>
        ) : null;

      case 'recent_tasks':
        return w.myTasks ? (
          <EngineWidgetShell key={id} title="Recent Tasks" subtitle="Latest assigned or updated tasks" actionHref="/tasks?scope=mine&view=list" actionLabel="View All" {...commonShell}>
            {w.myTasks.recent.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No assigned tasks yet.</p>
            ) : (
              <div className="space-y-2">
                {w.myTasks.recent.map((t: any) => (
                  <Link key={t.id} href={`/tasks/${t.id}/review`} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-100 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{t.title}</p>
                      <p className="text-[10px] text-slate-500 truncate">{t.project_name || 'Internal'} • {t.task_code}</p>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 shrink-0">
                      {t.status}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </EngineWidgetShell>
        ) : null;

      case 'team_kpis':
        return w.team ? (
          <EngineWidgetShell key={id} title="Team & Operations KPIs" subtitle="Scoped to your authorized team" actionHref="/tasks?scope=all&view=list" actionLabel="Team Tasks" {...commonShell}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <EngineKpiCard label="Total Team Tasks" value={w.team.totalTasks} icon={CheckSquare} href="/tasks?scope=all&view=list" />
              <EngineKpiCard label="Completed" value={w.team.completed} icon={CheckCircle2} accentClass="bg-emerald-50 text-emerald-600" href="/tasks?scope=all&view=list" />
              <EngineKpiCard label="Pending Review" value={w.team.inReviewCount} icon={ShieldCheck} accentClass="bg-amber-50 text-amber-600" href="/tasks?view=board" />
              <EngineKpiCard label="Overdue" value={w.team.overdue} icon={AlertTriangle} accentClass="bg-rose-50 text-rose-600" href="/tasks?scope=all&view=list" />
            </div>
          </EngineWidgetShell>
        ) : null;

      case 'team_workload_chart':
        return w.team ? (
          <EngineWidgetShell key={id} title="Team Workload" subtitle="Active vs completed tasks by assignee" actionHref="/tasks?view=workload" actionLabel="Workload View" {...commonShell}>
            <EngineBarChart
              data={w.team.workloadChart}
              xKey="name"
              bars={[
                { key: 'active', label: 'Active', color: '#0d52b9' },
                { key: 'completed', label: 'Completed', color: '#16A58A' },
              ]}
            />
          </EngineWidgetShell>
        ) : null;

      case 'pending_reviews':
        return w.team ? (
          <EngineWidgetShell key={id} title="Pending Reviews & Approvals" subtitle="Tasks waiting for review" actionHref="/tasks?view=board" actionLabel="Review Queue" {...commonShell}>
            {w.team.pendingReviews.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No pending reviews right now.</p>
            ) : (
              <div className="space-y-2">
                {w.team.pendingReviews.map((t: any) => (
                  <Link key={t.id} href={`/tasks/${t.id}/review`} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50/60 hover:bg-amber-50 border border-amber-200/70 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{t.title}</p>
                      <p className="text-[10px] text-slate-500">{t.assignee_name || 'Unassigned'} • {t.project_name || 'Internal'}</p>
                    </div>
                    <span className="text-[10px] font-bold text-amber-800 shrink-0">Review</span>
                  </Link>
                ))}
              </div>
            )}
          </EngineWidgetShell>
        ) : null;

      case 'projects_kpis':
        return w.projects ? (
          <EngineWidgetShell key={id} title="Project Overview" actionHref="/projects" actionLabel="All Projects" {...commonShell}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <EngineKpiCard label="Total Projects" value={w.projects.total} icon={FolderKanban} href="/projects" />
              <EngineKpiCard label="Active" value={w.projects.active} icon={Clock} accentClass="bg-indigo-50 text-indigo-600" href="/projects" />
              <EngineKpiCard label="Completed" value={w.projects.completed} icon={CheckCircle2} accentClass="bg-emerald-50 text-emerald-600" href="/projects" />
              <EngineKpiCard label="Delayed" value={w.projects.delayed} icon={AlertTriangle} accentClass="bg-rose-50 text-rose-600" href="/projects" />
            </div>
          </EngineWidgetShell>
        ) : null;

      case 'projects_progress':
        return w.projects ? (
          <EngineWidgetShell key={id} title="Active Projects Progress" actionHref="/projects" actionLabel="View Projects" {...commonShell}>
            {w.projects.list.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No projects found.</p>
            ) : (
              <div className="space-y-3">
                {w.projects.list.map((p: any) => (
                  <Link key={p.id} href={`/projects/${p.id}`} className="block space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-800 truncate">{p.title}</span>
                      <span className="font-bold text-[#0d52b9]">{p.progress ?? 0}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-[#0d52b9] rounded-full" style={{ width: `${p.progress ?? 0}%` }} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </EngineWidgetShell>
        ) : null;

      case 'hr_kpis':
        return w.hr ? (
          <EngineWidgetShell key={id} title="Workforce & HR KPIs" actionHref="/hrms/employees" actionLabel="HRMS" {...commonShell}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <EngineKpiCard label="Total Employees" value={w.hr.totalEmployees} icon={Users} href="/hrms/employees" />
              <EngineKpiCard label="Active" value={w.hr.activeEmployees} icon={CheckCircle2} accentClass="bg-emerald-50 text-emerald-600" href="/organization?tab=employee-tree" />
              <EngineKpiCard label="Departments" value={w.hr.departmentsCount} icon={Building2} accentClass="bg-indigo-50 text-indigo-600" href="/organization?tab=department-directory" />
              <EngineKpiCard label="Pending Leaves" value={w.hr.pendingLeaves} icon={Clock} accentClass="bg-amber-50 text-amber-600" href="/hrms/leave" />
            </div>
          </EngineWidgetShell>
        ) : null;

      case 'department_chart':
        return w.hr ? (
          <EngineWidgetShell key={id} title="Department Distribution" subtitle="Employees per department" actionHref="/organization?tab=department-tree" actionLabel="Department Tree" {...commonShell}>
            <EngineBarChart data={w.hr.departmentChart} xKey="name" bars={[{ key: 'count', label: 'Employees', color: '#0d52b9' }]} />
          </EngineWidgetShell>
        ) : null;

      case 'hr_recent_hires':
        return w.hr ? (
          <EngineWidgetShell key={id} title="Recent Joiners" actionHref="/organization?tab=new-hires" actionLabel="View All" {...commonShell}>
            <div className="space-y-2">
              {w.hr.recentHires.map((emp: any) => (
                <div key={emp.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <UserAvatar name={emp.name} src={emp.avatar_img} sizeClass="w-8 h-8 text-[11px]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{emp.name}</p>
                    <p className="text-[10px] text-slate-500 truncate">{emp.designation} • {emp.department}</p>
                  </div>
                  <UserPlus className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                </div>
              ))}
            </div>
          </EngineWidgetShell>
        ) : null;

      case 'finance_kpis':
        return w.finance ? (
          <EngineWidgetShell key={id} title="Financial Overview" actionHref="/invoices" actionLabel="Finance" {...commonShell}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <EngineKpiCard label="Total Revenue" value={formatINR(w.finance.totalRevenue)} icon={DollarSign} accentClass="bg-emerald-50 text-emerald-600" href="/payments" />
              <EngineKpiCard label="Total Expenses" value={formatINR(w.finance.totalExpenses)} icon={CreditCard} accentClass="bg-rose-50 text-rose-600" href="/finance/expenses" />
              <EngineKpiCard label="Outstanding" value={formatINR(w.finance.outstandingInvoices)} icon={Receipt} accentClass="bg-amber-50 text-amber-600" href="/invoices" />
              <EngineKpiCard label="Net Profit" value={formatINR(w.finance.netProfit)} icon={TrendingUp} href="/finance/reports" />
            </div>
          </EngineWidgetShell>
        ) : null;

      case 'finance_chart':
        return w.finance ? (
          <EngineWidgetShell key={id} title="Revenue vs Expenses" subtitle="Live PostgreSQL financial totals" {...commonShell}>
            <EngineBarChart data={w.finance.comparisonChart} xKey="name" bars={[{ key: 'amount', label: 'Amount (₹)', color: '#0d52b9' }]} />
          </EngineWidgetShell>
        ) : null;

      case 'invoice_status_chart':
        return w.finance ? (
          <EngineWidgetShell key={id} title="Invoice Status Breakdown" {...commonShell}>
            <EngineDonutChart data={w.finance.invoiceStatusChart} emptyLabel="No invoices recorded yet" />
          </EngineWidgetShell>
        ) : null;

      case 'recent_invoices':
        return w.finance ? (
          <EngineWidgetShell key={id} title="Recent Invoices" actionHref="/invoices" actionLabel="View All" {...commonShell}>
            {w.finance.recentInvoices.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No invoices recorded.</p>
            ) : (
              <div className="space-y-2">
                {w.finance.recentInvoices.map((inv: any) => (
                  <div key={inv.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{inv.invoice_number || `INV-${inv.id}`}</p>
                      <p className="text-[10px] text-slate-500 truncate">{inv.client_name || 'Client'}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-slate-900">{formatINR(inv.amount)}</p>
                      <p className="text-[10px] text-slate-500">{inv.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </EngineWidgetShell>
        ) : null;

      case 'sales_kpis':
        return w.sales ? (
          <EngineWidgetShell key={id} title="Sales & Pipeline KPIs" actionHref="/crm/leads" actionLabel="CRM" {...commonShell}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <EngineKpiCard label="Total Leads" value={w.sales.totalLeads} icon={Users} href="/crm/leads" />
              <EngineKpiCard label="Active Deals" value={w.sales.activeDeals} icon={TrendingUp} accentClass="bg-indigo-50 text-indigo-600" href="/crm/pipeline" />
              <EngineKpiCard label="Converted" value={w.sales.converted} icon={CheckCircle2} accentClass="bg-emerald-50 text-emerald-600" href="/crm/leads" />
              <EngineKpiCard label="Pipeline Value" value={formatINR(w.sales.pipelineValue)} icon={DollarSign} href="/crm/reports" />
            </div>
          </EngineWidgetShell>
        ) : null;

      case 'sales_pipeline_chart':
        return w.sales ? (
          <EngineWidgetShell key={id} title="Lead Conversion & Status" {...commonShell}>
            <EngineBarChart data={w.sales.statusChart} xKey="name" bars={[{ key: 'count', label: 'Leads', color: '#16A58A' }]} />
          </EngineWidgetShell>
        ) : null;

      case 'recent_leads':
        return w.sales ? (
          <EngineWidgetShell key={id} title="Recent Leads" actionHref="/crm/leads" actionLabel="View All" {...commonShell}>
            {w.sales.recentLeads.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No leads found.</p>
            ) : (
              <div className="space-y-2">
                {w.sales.recentLeads.map((l: any) => (
                  <div key={l.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{l.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">{l.company || l.source || 'Direct'}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-slate-700 shrink-0">
                      {l.status || 'New'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </EngineWidgetShell>
        ) : null;

      case 'announcements':
        return (
          <EngineWidgetShell key={id} title="Announcements" actionHref="/organization?tab=announcements" actionLabel="View All" {...commonShell}>
            <EngineAnnouncementsList items={w.announcements || []} />
          </EngineWidgetShell>
        );

      case 'notifications':
        return (
          <EngineWidgetShell key={id} title="Smart Notifications" actionHref="/employee/notifications" actionLabel="View All" {...commonShell}>
            {(w.notifications || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">You are all caught up.</p>
            ) : (
              <div className="space-y-2">
                {(w.notifications || []).map((n: any) => (
                  <div key={n.id} className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs ${n.is_read ? 'bg-slate-50 border-slate-100' : 'bg-blue-50/60 border-blue-100'}`}>
                    <Bell className="w-3.5 h-3.5 text-[#0d52b9] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{n.title}</p>
                      <p className="text-[10px] text-slate-500 line-clamp-2">{n.message}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </EngineWidgetShell>
        );

      case 'recent_activities':
        return (
          <EngineWidgetShell key={id} title="Recent Activities" subtitle="Latest workspace events" {...commonShell}>
            <EngineActivityList items={w.activities || []} />
          </EngineWidgetShell>
        );

      default:
        return null;
    }
  };

  const visibleOrder = order.filter((id) => !hidden.includes(id));

  return (
    <div className="space-y-5">
      <EngineWelcomeBanner
        user={data.user}
        roleLabel={data.roleLabel}
        range={range}
        onRangeChange={(r) => setRange(r)}
        onToggleCustomize={() => setCustomizing((v) => !v)}
        customizing={customizing}
        onRefresh={() => loadDashboard(range)}
        loading={loading}
      />

      {/* Customization Toolbar */}
      {customizing && (
        <div className="bg-white rounded-2xl border border-[#0d52b9]/30 p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-900">Customize Your Dashboard</p>
              <p className="text-[11px] text-slate-500">Drag widgets to reorder or toggle visibility below. Permissions are always enforced.</p>
            </div>
            <div className="flex items-center gap-2">
              {isAdminRole && (
                <button
                  type="button"
                  onClick={openRoleConfigModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" /> Role Defaults
                </button>
              )}
              <button
                type="button"
                onClick={handleResetPrefs}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
              <button
                type="button"
                onClick={handleSavePrefs}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0d52b9] text-white text-xs font-semibold hover:bg-[#093f93] cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Layout'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {data.config.permittedWidgets.map((pw) => {
              const isHidden = hidden.includes(pw.id);
              return (
                <button
                  key={pw.id}
                  type="button"
                  onClick={() => handleToggleWidget(pw.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isHidden
                      ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                      : 'bg-blue-50 text-[#0d52b9] border-blue-200'
                  }`}
                >
                  {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  {pw.title}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Dynamic Widget Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {visibleOrder.map((id) => {
          const el = renderWidget(id);
          if (!el) return null;
          return (
            <div key={id} className={isFullWidthWidget(id) ? 'xl:col-span-2' : ''}>
              {el}
            </div>
          );
        })}
      </div>

      {/* Admin Role Default Configuration Modal */}
      {showRoleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Configure Default Role Dashboards</h3>
              <button type="button" onClick={() => setShowRoleModal(false)} className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Role</label>
                <select
                  value={selectedRoleKey}
                  onChange={(e) => {
                    const key = e.target.value;
                    setSelectedRoleKey(key);
                    const found = roleConfigs.find((r) => r.key === key);
                    setRoleHiddenDraft(found?.saved?.hidden_widgets || []);
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {roleConfigs.map((r) => (
                    <option key={r.key} value={r.key}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <p className="font-semibold text-slate-700 mb-2">Toggle Default Widgets</p>
                <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto">
                  {catalog.map((cw) => {
                    const off = roleHiddenDraft.includes(cw.id);
                    return (
                      <label key={cw.id} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!off}
                          onChange={() =>
                            setRoleHiddenDraft((prev) =>
                              off ? prev.filter((x) => x !== cw.id) : [...prev, cw.id]
                            )
                          }
                          className="rounded border-slate-300 text-[#0d52b9]"
                        />
                        <span className="truncate font-medium text-slate-700">{cw.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowRoleModal(false)} className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button type="button" onClick={handleSaveRoleDefault} className="px-4 py-2 bg-[#0d52b9] text-white rounded-xl font-semibold cursor-pointer">
                  Save Role Default
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
