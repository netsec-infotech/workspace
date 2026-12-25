'use client';

import React from 'react';
import Link from 'next/link';
import NexusKpiCard from '@/components/NexusKpiCard';
import {
  Users,
  UserCheck,
  Building2,
  FolderKanban,
  CheckSquare,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldCheck,
  MessageSquareWarning,
  TrendingUp,
  DollarSign,
  Receipt,
  CreditCard,
  BarChart3,
  Plus,
  Bell,
  Calendar,
  Activity,
  ArrowRight,
  UserPlus,
  ClipboardList,
} from 'lucide-react';

function fmtINR(v: number) {
  const n = Number(v || 0);
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtDate(val?: string | null) {
  if (!val) return '—';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function SectionCard({
  title,
  subtitle,
  actionHref,
  actionLabel,
  children,
}: {
  title: string;
  subtitle?: string;
  actionHref?: string;
  actionLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#101526]">{title}</h3>
          {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
        </div>
        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7157DB] hover:underline"
          >
            {actionLabel} <ArrowRight className="w-3 h-3" />
          </Link>
        )}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function TaskBreakdownStrip({ t }: { t: any }) {
  const items = [
    { label: 'Total', value: t.total ?? 0, color: 'text-[#101526] bg-slate-100' },
    { label: 'To Do', value: t.todo ?? 0, color: 'text-blue-700 bg-blue-50' },
    { label: 'In Progress', value: t.inProgress ?? 0, color: 'text-[#7157DB] bg-purple-50' },
    { label: 'In Review', value: t.inReview ?? 0, color: 'text-[#B47814] bg-amber-50' },
    { label: 'Changes Req.', value: t.changesRequested ?? 0, color: 'text-[#DC4545] bg-rose-50' },
    { label: 'Completed', value: t.completed ?? 0, color: 'text-[#16A58A] bg-emerald-50' },
    { label: 'Overdue', value: t.overdue ?? 0, color: 'text-[#DC4545] bg-rose-100/70' },
  ];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
      {items.map((it) => (
        <div key={it.label} className={`rounded-xl px-3 py-2.5 text-center ${it.color}`}>
          <div className="text-lg font-extrabold tabular-nums">{it.value}</div>
          <div className="text-[10px] font-semibold opacity-85">{it.label}</div>
        </div>
      ))}
    </div>
  );
}

function QuickActionsBar({ actions }: { actions: Array<{ label: string; href: string; icon: React.ElementType; primary?: boolean }> }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.map((a) => {
        const Icon = a.icon;
        return (
          <Link
            key={a.label}
            href={a.href}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              a.primary
                ? 'bg-[#2E1A47] hover:bg-[#3f2561] text-white shadow-xs'
                : 'bg-white hover:bg-slate-50 text-[#101526] border border-slate-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {a.label}
          </Link>
        );
      })}
    </div>
  );
}

// =====================================================================
// 1. SUPER ADMIN DASHBOARD
// =====================================================================
export function SuperAdminDashboard({ data }: { data: any }) {
  const org = data.organization || {};
  const tasks = data.taskOverview || {};
  const proj = data.projectOverview || {};
  const fin = data.finance || {};
  const sales = data.sales || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#101526]">Super Admin Dashboard</h1>
          <p className="text-xs text-slate-500">Complete organization-wide live overview across operations, finance, sales &amp; teams</p>
        </div>
        <QuickActionsBar
          actions={[
            { label: 'Add User', href: '/team/create', icon: UserPlus, primary: true },
            { label: 'Create Project', href: '/projects/new', icon: FolderKanban },
            { label: 'Assign Task', href: '/team/assign-task', icon: Plus },
            { label: 'Manage Team', href: '/team', icon: Users },
            { label: 'View Reports', href: '/reports', icon: BarChart3 },
          ]}
        />
      </div>

      {/* Organization KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <NexusKpiCard label="Total Employees" value={org.totalEmployees ?? 0} subtitle={`${org.activeEmployees ?? 0} active · ${org.inactiveEmployees ?? 0} inactive`} icon={Users} variant="plum" />
        <NexusKpiCard label="Departments" value={org.totalDepartments ?? 0} subtitle="Active org units" icon={Building2} variant="blue" />
        <NexusKpiCard label="Projects" value={proj.total ?? 0} subtitle={`${proj.active ?? 0} active · ${proj.completed ?? 0} completed`} icon={FolderKanban} variant="emerald" />
        <NexusKpiCard label="Total Tasks" value={tasks.total ?? 0} subtitle={`${tasks.inReview ?? 0} pending review`} icon={CheckSquare} variant="orange" />
      </div>

      {/* Task Overview */}
      <SectionCard title="Task Overview" subtitle="Live lifecycle counts across the organization" actionHref="/tasks" actionLabel="Open Workspace">
        <TaskBreakdownStrip t={tasks} />
      </SectionCard>

      {/* Finance & Sales Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard title="Finance Overview" subtitle="Payments, expenses & outstanding invoices" actionHref="/invoices" actionLabel="Finance">
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#16A58A]"><DollarSign className="w-3.5 h-3.5" /> Revenue</div>
              <div className="text-lg font-extrabold text-[#101526] mt-1">{fmtINR(fin.totalRevenue)}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-100">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#DC4545]"><CreditCard className="w-3.5 h-3.5" /> Expenses</div>
              <div className="text-lg font-extrabold text-[#101526] mt-1">{fmtINR(fin.totalExpenses)}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-100">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#B47814]"><Clock className="w-3.5 h-3.5" /> Pending Payments</div>
              <div className="text-lg font-extrabold text-[#101526] mt-1">{fmtINR(fin.pendingPayments)}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-100">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7157DB]"><Receipt className="w-3.5 h-3.5" /> Outstanding Invoices</div>
              <div className="text-lg font-extrabold text-[#101526] mt-1">{fmtINR(fin.outstandingInvoices)}</div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Sales & Marketing Overview" subtitle="Live CRM leads & pipeline" actionHref="/crm/leads" actionLabel="Open CRM">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-[11px] font-semibold text-slate-500">Total Leads</div>
              <div className="text-lg font-extrabold text-[#101526] mt-1">{sales.totalLeads ?? 0}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-100">
              <div className="text-[11px] font-semibold text-blue-700">Active Deals</div>
              <div className="text-lg font-extrabold text-[#101526] mt-1">{sales.activeDeals ?? 0}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
              <div className="text-[11px] font-semibold text-[#16A58A]">Converted</div>
              <div className="text-lg font-extrabold text-[#101526] mt-1">{sales.convertedLeads ?? 0}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-100">
              <div className="text-[11px] font-semibold text-[#7157DB]">Pipeline</div>
              <div className="text-lg font-extrabold text-[#101526] mt-1">{fmtINR(sales.pipelineValue)}</div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Team, Departments & Activities */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <SectionCard title="Departments" subtitle="Employees per department">
          <div className="space-y-2.5 text-xs">
            {(data.departments || []).slice(0, 6).map((d: any) => (
              <div key={d.department} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                <span className="font-semibold text-slate-700">{d.department}</span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-[#7157DB]">
                  {d.active}/{d.total} active
                </span>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Employee Workload" subtitle="Active vs completed tasks" actionHref="/tasks?view=workload" actionLabel="Workload">
          <div className="space-y-2.5 text-xs">
            {(data.employeeWorkload || []).length === 0 ? (
              <p className="text-slate-400">No assigned tasks yet.</p>
            ) : (
              (data.employeeWorkload || []).map((w: any) => (
                <div key={w.name} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-800">{w.name}</span>
                    <span className="text-[11px] text-slate-500">{w.active} active · {w.completed} done</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#7157DB] to-[#36C8AE]"
                      style={{ width: `${w.total > 0 ? Math.round((w.completed / w.total) * 100) : 0}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </SectionCard>

        <SectionCard title="Recent Activities" subtitle="Latest audit events">
          <div className="space-y-2.5 text-xs">
            {(data.recentActivities || []).length === 0 ? (
              <p className="text-slate-400">No recent activities.</p>
            ) : (
              (data.recentActivities || []).slice(0, 6).map((a: any) => (
                <div key={a.id} className="flex items-start gap-2">
                  <Activity className="w-3.5 h-3.5 text-[#7157DB] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-slate-700 leading-snug">{a.title}</p>
                    <span className="text-[10px] text-slate-400">{a.time}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

// =====================================================================
// 2. ADMIN DASHBOARD
// =====================================================================
export function AdminDashboard({ data }: { data: any }) {
  const org = data.organization || {};
  const tasks = data.taskOverview || {};
  const proj = data.projectOverview || {};
  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#101526]">Admin Dashboard</h1>
          <p className="text-xs text-slate-500">Operational overview of employees, projects, tasks &amp; reviews</p>
        </div>
        <QuickActionsBar
          actions={[
            { label: 'Assign Task', href: '/team/assign-task', icon: Plus, primary: true },
            { label: 'Review Queue', href: '/tasks?view=review', icon: ShieldCheck },
            { label: 'Projects', href: '/projects', icon: FolderKanban },
          ]}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <NexusKpiCard label="Total Employees" value={org.totalEmployees ?? 0} subtitle={`${org.activeEmployees ?? 0} active`} icon={Users} variant="plum" />
        <NexusKpiCard label="Active Projects" value={proj.active ?? 0} subtitle={`${proj.completed ?? 0} completed`} icon={FolderKanban} variant="blue" />
        <NexusKpiCard label="Assigned Tasks" value={tasks.total ?? 0} subtitle={`${tasks.inProgress ?? 0} in progress`} icon={CheckSquare} variant="emerald" />
        <NexusKpiCard label="Pending Reviews" value={tasks.inReview ?? 0} subtitle="Awaiting approval" icon={ShieldCheck} variant="orange" />
        <NexusKpiCard label="Overdue Tasks" value={tasks.overdue ?? 0} subtitle="Needs attention" icon={AlertTriangle} variant="red" />
      </div>
      <SectionCard title="Task Overview" actionHref="/tasks" actionLabel="All Tasks">
        <TaskBreakdownStrip t={tasks} />
      </SectionCard>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard title="Department Overview">
          <div className="space-y-2 text-xs">
            {(data.departments || []).map((d: any) => (
              <div key={d.department} className="flex justify-between py-1.5 border-b border-slate-100 last:border-0">
                <span className="font-semibold text-slate-700">{d.department}</span>
                <span className="font-bold text-[#7157DB]">{d.active} active / {d.total}</span>
              </div>
            ))}
          </div>
        </SectionCard>
        <SectionCard title="Recent Activities">
          <div className="space-y-2 text-xs">
            {(data.recentActivities || []).map((a: any) => (
              <div key={a.id} className="flex justify-between gap-3 py-1 border-b border-slate-100 last:border-0">
                <span className="text-slate-700 truncate">{a.title}</span>
                <span className="text-[10px] text-slate-400 shrink-0">{a.time}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

// =====================================================================
// 3. MANAGER DASHBOARD
// =====================================================================
export function ManagerDashboard({ data }: { data: any }) {
  const org = data.organization || {};
  const tasks = data.taskOverview || {};
  const proj = data.projectOverview || {};
  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#101526]">Manager Dashboard</h1>
          <p className="text-xs text-slate-500">
            Team execution, reviews &amp; project delivery{data.user?.department ? ` · ${data.user.department}` : ''}
          </p>
        </div>
        <QuickActionsBar
          actions={[
            { label: 'Assign Task', href: '/team/assign-task', icon: Plus, primary: true },
            { label: 'Review Tasks', href: '/tasks?view=review', icon: ShieldCheck },
            { label: 'View Team', href: '/team', icon: Users },
          ]}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <NexusKpiCard label="Team Members" value={org.totalEmployees ?? 0} subtitle={`${org.activeEmployees ?? 0} active`} icon={Users} variant="plum" />
        <NexusKpiCard label="Pending Reviews" value={tasks.inReview ?? 0} subtitle="Awaiting decision" icon={ShieldCheck} variant="orange" />
        <NexusKpiCard label="Changes Requested" value={tasks.changesRequested ?? 0} subtitle="Returned to team" icon={MessageSquareWarning} variant="red" />
        <NexusKpiCard label="Project Progress" value={`${proj.avgProgress ?? 0}%`} subtitle={`${proj.active ?? 0} active projects`} icon={TrendingUp} variant="emerald" />
      </div>
      <SectionCard title="Task Overview" actionHref="/tasks" actionLabel="Manage Tasks">
        <TaskBreakdownStrip t={tasks} />
      </SectionCard>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard title="Pending Review Queue" actionHref="/tasks?view=review" actionLabel="Open Review">
          {(data.pendingReviews || []).length === 0 ? (
            <p className="text-xs text-slate-400">No tasks currently awaiting your review.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {data.pendingReviews.map((t: any) => (
                <div key={t.id} className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/60 border border-amber-100">
                  <div className="min-w-0">
                    <div className="font-bold text-[#101526] truncate">{t.title}</div>
                    <div className="text-[11px] text-slate-500">{t.assignee_name || 'Unassigned'} · {t.project_name || 'Internal'}</div>
                  </div>
                  <span className="text-[10px] font-bold text-[#B47814] shrink-0">{fmtDate(t.submitted_at || t.due_date)}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
        <SectionCard title="Team Workload" actionHref="/tasks?view=workload" actionLabel="Workload">
          <div className="space-y-2.5 text-xs">
            {(data.employeeWorkload || []).map((w: any) => (
              <div key={w.name} className="space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-800">{w.name}</span>
                  <span className="text-[11px] text-slate-500">{w.active} active · {w.completed} done</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full bg-[#7157DB]" style={{ width: `${w.total > 0 ? Math.round((w.completed / w.total) * 100) : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

// =====================================================================
// 4. HR DASHBOARD
// =====================================================================
export function HRDashboard({ data }: { data: any }) {
  const org = data.organization || {};
  const hr = data.hr || {};
  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#101526]">HR Dashboard</h1>
          <p className="text-xs text-slate-500">Employees, onboarding, attendance &amp; leave approvals</p>
        </div>
        <QuickActionsBar
          actions={[
            { label: 'Employees', href: '/hrms/employees', icon: Users, primary: true },
            { label: 'Attendance', href: '/hrms/attendance', icon: Clock },
            { label: 'Leave Requests', href: '/hrms/leave', icon: Calendar },
          ]}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <NexusKpiCard label="Total Employees" value={org.totalEmployees ?? 0} subtitle={`${org.activeEmployees ?? 0} active`} icon={Users} variant="plum" />
        <NexusKpiCard label="New Joiners (30d)" value={hr.newJoiners ?? 0} subtitle="Recent onboarding" icon={UserCheck} variant="emerald" />
        <NexusKpiCard label="Present Today" value={hr.presentToday ?? 0} subtitle={`${hr.totalAttendanceToday ?? 0} logged`} icon={Clock} variant="blue" />
        <NexusKpiCard label="Pending Leaves" value={hr.pendingLeaves ?? 0} subtitle={`${hr.approvedLeaves ?? 0} approved`} icon={Calendar} variant="orange" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard title="Department Overview">
          <div className="space-y-2 text-xs">
            {(data.departments || []).map((d: any) => (
              <div key={d.department} className="flex justify-between py-1.5 border-b border-slate-100 last:border-0">
                <span className="font-semibold text-slate-700">{d.department}</span>
                <span className="font-bold text-[#16A58A]">{d.active} active / {d.total}</span>
              </div>
            ))}
          </div>
        </SectionCard>
        <SectionCard title="Recent Employee Activities">
          <div className="space-y-2 text-xs">
            {(data.recentActivities || []).map((a: any) => (
              <div key={a.id} className="flex justify-between gap-2 py-1 border-b border-slate-100 last:border-0">
                <span className="text-slate-700 truncate">{a.title}</span>
                <span className="text-[10px] text-slate-400 shrink-0">{a.time}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

// =====================================================================
// 5. TEAM LEADER DASHBOARD
// =====================================================================
export function TeamLeaderDashboard({ data }: { data: any }) {
  const org = data.organization || {};
  const tasks = data.taskOverview || {};
  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#101526]">Team Leader Dashboard</h1>
          <p className="text-xs text-slate-500">Daily team task progress, reviews &amp; workload</p>
        </div>
        <QuickActionsBar
          actions={[
            { label: 'Assign Task', href: '/team/assign-task', icon: Plus, primary: true },
            { label: 'Review Tasks', href: '/tasks?view=review', icon: ShieldCheck },
          ]}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <NexusKpiCard label="Team Members" value={org.totalEmployees ?? 0} subtitle="In scope" icon={Users} variant="plum" />
        <NexusKpiCard label="Assigned Tasks" value={tasks.total ?? 0} subtitle="Active queue" icon={ClipboardList} variant="blue" />
        <NexusKpiCard label="In Progress" value={tasks.inProgress ?? 0} subtitle="Executing" icon={Clock} variant="emerald" />
        <NexusKpiCard label="Pending Reviews" value={tasks.inReview ?? 0} subtitle="To review" icon={ShieldCheck} variant="orange" />
        <NexusKpiCard label="Overdue" value={tasks.overdue ?? 0} subtitle="Past due" icon={AlertTriangle} variant="red" />
      </div>
      <SectionCard title="Team Workload & Completion" actionHref="/tasks?view=workload" actionLabel="Workload">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {(data.employeeWorkload || []).map((w: any) => {
            const pct = w.total > 0 ? Math.round((w.completed / w.total) * 100) : 0;
            return (
              <div key={w.name} className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                <div className="flex justify-between">
                  <span className="font-bold text-[#101526]">{w.name}</span>
                  <span className="font-semibold text-[#7157DB]">{pct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-[#7157DB] to-[#36C8AE]" style={{ width: `${pct}%` }} />
                </div>
                <div className="text-[11px] text-slate-500">{w.active} active · {w.completed} completed</div>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}

// =====================================================================
// 6. EMPLOYEE DASHBOARD (Personal Productivity Only)
// =====================================================================
export function EmployeeDashboard({ data }: { data: any }) {
  const s = data.myStats || {};
  const p = data.progress || {};
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#101526]">My Dashboard</h1>
          <p className="text-xs text-slate-500">
            Welcome back, {data.user?.name || 'Team Member'} — your personal tasks, progress &amp; updates
          </p>
        </div>
        <Link
          href="/tasks?scope=mine&view=list"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7157DB] hover:bg-[#5E44C7] text-white text-xs font-bold shadow-xs self-start"
        >
          <CheckSquare className="w-3.5 h-3.5" /> Open My Tasks
        </Link>
      </div>

      {/* My Overview */}
      <SectionCard title="My Overview" subtitle="Live counts of your assigned tasks only">
        <TaskBreakdownStrip t={s} />
      </SectionCard>

      {/* My Progress */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <NexusKpiCard label="Task Completion" value={`${p.taskCompletionPct ?? 0}%`} subtitle={`${s.completed ?? 0} of ${s.total ?? 0} done`} icon={CheckCircle2} variant="emerald" />
        <NexusKpiCard label="Subtask Progress" value={`${p.subtaskPct ?? 0}%`} subtitle={`${p.subtaskDone ?? 0}/${p.subtaskTotal ?? 0} subtasks`} icon={ClipboardList} variant="plum" />
        <NexusKpiCard label="Checklist Completion" value={`${p.checklistPct ?? 0}%`} subtitle={`${p.checklistDone ?? 0}/${p.checklistTotal ?? 0} items`} icon={CheckSquare} variant="blue" />
        <NexusKpiCard label="Time Tracked" value={`${Number(p.loggedHours || 0)}h`} subtitle={`Est: ${Number(p.estimatedHours || 0)}h`} icon={Clock} variant="orange" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard title="Tasks Requiring Attention" subtitle="Changes requested or overdue" actionHref="/tasks?scope=mine&view=list" actionLabel="View All">
          {(data.attentionTasks || []).length === 0 ? (
            <p className="text-xs text-slate-400">You&apos;re all caught up! No urgent tasks right now.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {data.attentionTasks.map((t: any) => (
                <div key={t.id} className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-100 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#101526] truncate">{t.title}</div>
                    <div className="text-[11px] text-[#DC4545] truncate">
                      {t.status}{t.latest_review_comment ? ` · ${t.latest_review_comment}` : ''}
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-[#DC4545] shrink-0">{fmtDate(t.due_date)}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Upcoming Deadlines" subtitle="Your next due tasks">
          {(data.upcomingDeadlines || []).length === 0 ? (
            <p className="text-xs text-slate-400">No upcoming deadlines scheduled.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {data.upcomingDeadlines.map((t: any) => (
                <div key={t.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#101526] truncate">{t.title}</div>
                    <div className="text-[11px] text-slate-500">{t.project_name || 'Internal'} · {t.status}</div>
                  </div>
                  <span className="text-[10px] font-bold text-[#7157DB] shrink-0">{fmtDate(t.due_date)}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SectionCard title="Recently Assigned Tasks" actionHref="/tasks?scope=mine&view=list" actionLabel="My Tasks">
          {(data.recentTasks || []).length === 0 ? (
            <p className="text-xs text-slate-400">No tasks assigned yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {data.recentTasks.map((t: any) => (
                <div key={t.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-bold text-[#7157DB] mr-1.5">{t.task_code}</span>
                    <span className="font-semibold text-[#101526]">{t.title}</span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-500 shrink-0">{t.progress ?? 0}%</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="My Notifications" subtitle="Assignments, feedback & approvals">
          {(data.notifications || []).length === 0 ? (
            <p className="text-xs text-slate-400">No new notifications.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {data.notifications.slice(0, 6).map((n: any) => (
                <div key={n.id} className="flex items-start gap-2 py-1 border-b border-slate-100 last:border-0">
                  <Bell className="w-3.5 h-3.5 text-[#7157DB] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#101526]">{n.title}</div>
                    {n.message && <p className="text-[11px] text-slate-500 truncate">{n.message}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
