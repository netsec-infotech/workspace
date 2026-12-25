'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Header from '@/components/Header';
import NexusKpiCard from '@/components/NexusKpiCard';
import BottomMetricCards from '@/components/BottomMetricCards';
import {
  Folder,
  Users,
  Ticket,
  ShieldAlert,
  TrendingUp,
  Zap,
  CheckSquare,
  Plus,
  ArrowRight,
  Clock,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import { apiFetch } from '@/lib/api';

const PIE_COLORS = ['#7157DB', '#10B981', '#2563EB', '#F97316', '#DC2626', '#2E1A47', '#06B6D4'];

function formatINR(val: number | string) {
  const num = Number(val || 0);
  if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  return `₹${num.toLocaleString('en-IN')}`;
}

export default function DashboardPage() {
  const [userName, setUserName] = useState('Super Admin');
  const [userRole, setUserRole] = useState('Super Admin');
  const [userEmail, setUserEmail] = useState('admin@netsecinfotech.com');
  const [stats, setStats] = useState<any>(null);
  const [crmMeta, setCrmMeta] = useState<any>(null);
  const [crmReports, setCrmReports] = useState<any>(null);
  const [taskMeta, setTaskMeta] = useState<any>(null);
  const [itsmReports, setItsmReports] = useState<any>(null);

  useEffect(() => {
    try {
      const stored = typeof window !== 'undefined' ? localStorage.getItem('netsec_user') : null;
      if (stored) {
        const u = JSON.parse(stored);
        setUserName(u.name || u.username || 'Super Admin');
        setUserRole(u.role || 'Super Admin');
        setUserEmail(u.email || 'admin@netsecinfotech.com');
      }
    } catch (_) {}

    const safeJson = async (url: string) => {
      try {
        const r = await apiFetch(url);
        return r.ok ? await r.json() : null;
      } catch {
        return null;
      }
    };

    Promise.all([
      safeJson('/api/stats'),
      safeJson('/api/crm/meta'),
      safeJson('/api/crm/reports'),
      safeJson('/api/tasks/meta'),
      safeJson('/api/itsm/reports'),
    ]).then(([st, cm, cr, tm, ir]) => {
      if (st) setStats(st);
      if (cm) setCrmMeta(cm);
      if (cr) setCrmReports(cr);
      if (tm) setTaskMeta(tm);
      if (ir) setItsmReports(ir);
    });
  }, []);

  const totalProjects = stats?.metrics?.totalProjects?.value ?? 0;
  const totalClients = stats?.metrics?.totalClients?.value ?? 0;
  const openTickets = stats?.metrics?.openTickets?.value ?? 0;
  const securityAlerts = stats?.metrics?.securityAlerts?.value ?? 0;
  const pipelineValue = crmMeta?.summary?.pipeline_value ?? 0;

  const projectTrend = stats?.projectTrend || [
    { month: 'Jan', inProgress: 8, completed: 5, onHold: 2 },
    { month: 'Feb', inProgress: 10, completed: 6, onHold: 2 },
    { month: 'Mar', inProgress: 11, completed: 7, onHold: 3 },
    { month: 'Apr', inProgress: 14, completed: 8, onHold: 2 },
    { month: 'May', inProgress: 15, completed: 10, onHold: 3 },
    { month: 'Jun', inProgress: 13, completed: 9, onHold: 2 },
  ];

  const serviceDist = stats?.serviceDistribution || [
    { name: 'Cyber Security', percentage: 30, color: '#7157DB' },
    { name: 'Web Development', percentage: 25, color: '#10B981' },
    { name: 'Cloud Services', percentage: 20, color: '#2563EB' },
    { name: 'IT Support', percentage: 15, color: '#F97316' },
    { name: 'Consulting', percentage: 10, color: '#2E1A47' },
  ];

  const taskStatusData = taskMeta?.statuses
    ? [
        { name: 'Open / To Do', value: Math.max(0, (taskMeta.summary?.total || 0) - (taskMeta.summary?.in_progress || 0) - (taskMeta.summary?.completed || 0)), color: '#2563EB' },
        { name: 'Active', value: taskMeta.summary?.in_progress || 0, color: '#7157DB' },
        { name: 'Completed', value: taskMeta.summary?.completed || 0, color: '#10B981' },
        { name: 'Overdue', value: taskMeta.summary?.overdue || 0, color: '#DC2626' },
      ].filter((x) => x.value > 0)
    : [];

  const crmStageData = crmReports?.byStage || [];
  const ticketPriorityData = itsmReports?.byPriority || [];
  const recentProjects = stats?.recentProjectsList || [];
  const recentActivity = stats?.recentActivity || [];

  return (
    <>
      <Header title="Super Admin Dashboard" subtitle="Enterprise Command Center" />

      <main className="p-4 sm:p-6 lg:p-7 space-y-5 w-full mx-auto">
        {/* Welcome Banner matching reference screenshot */}
        <div className="bg-white rounded-2xl border border-slate-200/80 px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div>
            <h1 className="text-xl font-extrabold text-[#101526] tracking-tight">
              Welcome back, {userName}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-slate-500">
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                {userRole}
              </span>
              <span>{userEmail}</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-600 font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live System Connected
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/itsm"
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
            >
              <Ticket className="w-3.5 h-3.5 text-[#2563EB]" /> Ticketing Portal
            </Link>
            <Link
              href="/crm/pipeline"
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
            >
              <TrendingUp className="w-3.5 h-3.5 text-[#10B981]" /> Sales Pipeline
            </Link>
            <Link
              href="/tasks?view=board"
              className="px-4 py-2 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" /> Open Tasks Board
            </Link>
          </div>
        </div>

        {/* TOP 5 KPI CARDS — 100% matching attached reference */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <NexusKpiCard
            label="Total Projects"
            value={totalProjects}
            subtitle="Active portfolio"
            icon={Folder}
            variant="plum"
            badgeLabel="Table"
            href="/projects"
          />
          <NexusKpiCard
            label="Active Clients"
            value={totalClients}
            subtitle="Enterprise accounts"
            icon={Users}
            variant="emerald"
            badgeLabel="Table"
            href="/clients"
          />
          <NexusKpiCard
            label="Open Tickets"
            value={openTickets}
            subtitle="Service desk queue"
            icon={Ticket}
            variant="blue"
            badgeLabel="Table"
            href="/itsm/tickets"
          />
          <NexusKpiCard
            label="Security Alerts"
            value={securityAlerts}
            subtitle="SIEM active events"
            icon={ShieldAlert}
            variant="red"
            badgeLabel="Table"
            href="/security-alerts"
          />
          <NexusKpiCard
            label="CRM Pipeline"
            value={formatINR(pipelineValue)}
            subtitle={`${crmMeta?.summary?.total_leads ?? 0} total leads`}
            icon={TrendingUp}
            variant="orange"
            badgeLabel="Table"
            href="/crm"
          />
        </div>

        {/* 4 QUICK ACTION CARDS — matching screenshot middle row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { title: 'Create Project', desc: 'Launch a new client or internal cybersecurity delivery project.', href: '/projects/new', cta: 'New Project →', icon: Folder, tint: 'bg-purple-50 text-[#7157DB]' },
            { title: 'Manage Tasks', desc: 'Organize sprints, Kanban boards, timelines, and team workloads.', href: '/tasks', cta: 'Open Tasks →', icon: CheckSquare, tint: 'bg-blue-50 text-[#2563EB]' },
            { title: 'CRM & Lead Engine', desc: 'Track deals, run ICP campaigns, and generate AI outreach drafts.', href: '/crm/leads', cta: 'View Leads →', icon: Zap, tint: 'bg-emerald-50 text-[#10B981]' },
            { title: 'IT Service Desk', desc: 'Handle incidents, SLA timers, IT assets, and customer tickets.', href: '/itsm', cta: 'Open Portal →', icon: Ticket, tint: 'bg-amber-50 text-[#F97316]' },
          ].map((a) => {
            const Icon = a.icon;
            return (
              <Link
                key={a.title}
                href={a.href}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between gap-3 hover:border-[#7157DB]/40 hover:shadow-sm transition-all"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${a.tint}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <h3 className="text-sm font-bold text-[#101526]">{a.title}</h3>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{a.desc}</p>
                </div>
                <span className="inline-flex w-fit px-3 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-[#101526] bg-slate-50">
                  {a.cta}
                </span>
              </Link>
            );
          })}
        </div>

        {/* PRIMARY GRAPHS: Operational Activity + Service Distribution Donut */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-[#101526]">Enterprise Operational Activity</h3>
                <p className="text-[11px] text-slate-400">Monthly projects completed, active &amp; on hold</p>
              </div>
              <Link href="/projects" className="text-[11px] font-semibold text-[#7157DB] hover:underline flex items-center gap-1">
                Details <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projectTrend} barGap={6}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="inProgress" name="In Progress" fill="#7157DB" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="completed" name="Completed" fill="#10B981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="onHold" name="On Hold" fill="#2563EB" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-[#101526]">Service Distribution</h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {totalProjects} Projects
              </span>
            </div>
            <div className="h-[200px] flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={serviceDist}
                    dataKey="percentage"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {serviceDist.map((entry: any, i: number) => (
                      <Cell key={i} fill={entry.color || PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => `${v}%`} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5 mt-2">
              {serviceDist.slice(0, 5).map((s: any, i: number) => (
                <div key={s.name} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-slate-600">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color || PIE_COLORS[i % PIE_COLORS.length] }} />
                    {s.name}
                  </span>
                  <span className="font-bold text-[#101526]">{s.percentage}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* SECONDARY GRAPHS: CRM Funnel + Task Breakdown + Ticket Priority */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-[#101526]">CRM Pipeline Funnel</h3>
              <Link href="/crm/reports" className="text-[11px] font-semibold text-[#7157DB] hover:underline">Report</Link>
            </div>
            <div className="h-[210px]">
              {crmStageData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">No CRM leads yet</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={crmStageData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="stage" tick={{ fontSize: 9 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#F97316" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-[#101526]">Task Execution Health</h3>
              <Link href="/tasks?view=reports" className="text-[11px] font-semibold text-[#7157DB] hover:underline">Tasks</Link>
            </div>
            <div className="h-[210px]">
              {taskStatusData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">No task data</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={taskStatusData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={74} paddingAngle={3}>
                      {taskStatusData.map((d, i) => <Cell key={i} fill={d.color} />)}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-[#101526]">Tickets by Priority</h3>
              <Link href="/itsm/reports" className="text-[11px] font-semibold text-[#7157DB] hover:underline">ITSM</Link>
            </div>
            <div className="h-[210px]">
              {ticketPriorityData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">No ticket data</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={ticketPriorityData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="priority" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="count" stroke="#2563EB" fill="#2563EB" fillOpacity={0.18} strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Bottom 4 KPI Cards */}
        <BottomMetricCards data={stats?.bottomMetrics} />

        {/* Recent Projects & Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-[#101526]">Recent Projects</h3>
              <Link href="/projects" className="text-xs font-semibold text-[#7157DB] hover:underline">View All</Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-[10px] uppercase text-slate-400 font-bold">
                  <tr><th className="py-2">Project</th><th className="py-2">Client</th><th className="py-2">Status</th><th className="py-2">Progress</th><th className="py-2 text-right">Due</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentProjects.slice(0, 5).map((p: any) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 font-semibold text-[#101526]">{p.name || p.title}</td>
                      <td className="py-2.5 text-slate-500">{p.client || p.client_name}</td>
                      <td className="py-2.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">{p.status}</span>
                      </td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-[#7157DB] rounded-full" style={{ width: `${p.progress || 0}%` }} />
                          </div>
                          <span className="text-[10px] font-bold text-slate-500">{p.progress || 0}%</span>
                        </div>
                      </td>
                      <td className="py-2.5 text-right text-slate-500">{p.dueDate || p.due_date || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <h3 className="text-sm font-bold text-[#101526] mb-3 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#10B981]" /> Recent Activity
            </h3>
            <div className="space-y-3">
              {recentActivity.slice(0, 5).map((a: any) => (
                <div key={a.id} className="flex items-start gap-2.5 text-xs">
                  <span className="w-2 h-2 rounded-full bg-[#7157DB] mt-1.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-slate-700 font-medium leading-snug">{a.title}</p>
                    <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <Clock className="w-2.5 h-2.5" /> {a.time}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
