'use client';

import React from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  ArrowRight,
  CheckSquare,
  FolderKanban,
  Plus,
  GitBranch,
  CreditCard,
  TrendingUp,
  Bell,
  Megaphone,
  Clock,
  Calendar,
  Pin,
  GripVertical,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';

export function formatINR(value: number) {
  const n = Number(value || 0);
  if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

export function EngineWidgetShell({
  title,
  subtitle,
  actionHref,
  actionLabel,
  draggable,
  onDragStart,
  onDragOver,
  onDrop,
  children,
}: {
  title: string;
  subtitle?: string;
  actionHref?: string;
  actionLabel?: string;
  draggable?: boolean;
  onDragStart?: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col ${
        draggable ? 'cursor-grab active:cursor-grabbing ring-1 ring-blue-100 hover:ring-[#0d52b9]/40' : ''
      }`}
    >
      <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {draggable && <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />}
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 truncate">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>}
          </div>
        </div>
        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0d52b9] hover:underline shrink-0"
          >
            {actionLabel} <ArrowRight className="w-3 h-3" />
          </Link>
        )}
      </div>
      <div className="p-4 flex-1">{children}</div>
    </div>
  );
}

export function EngineKpiCard({
  label,
  value,
  subtitle,
  icon: Icon,
  accentClass = 'bg-blue-50 text-[#0d52b9]',
  href,
}: {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: React.ElementType;
  accentClass?: string;
  href?: string;
}) {
  const inner = (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs hover:border-[#0d52b9]/50 hover:shadow-sm transition-all flex items-center justify-between gap-3 h-full">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-slate-500 truncate">{label}</p>
        <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5 truncate">{value}</p>
        {subtitle && <p className="text-[10px] font-medium text-slate-400 mt-0.5 truncate">{subtitle}</p>}
      </div>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accentClass}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {inner}
    </Link>
  ) : (
    inner
  );
}

export function EngineDonutChart({
  data,
  emptyLabel = 'No data available yet',
}: {
  data: Array<{ name: string; value: number; color: string }>;
  emptyLabel?: string;
}) {
  if (!data || data.length === 0) {
    return <p className="text-xs text-slate-400 py-10 text-center">{emptyLabel}</p>;
  }
  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div className="w-full sm:w-44 h-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={44} outerRadius={68} paddingAngle={3}>
              {data.map((entry, idx) => (
                <Cell key={idx} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="flex-1 w-full space-y-2">
        {data.map((d) => (
          <div key={d.name} className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
              <span className="text-slate-600 font-medium truncate">{d.name}</span>
            </div>
            <span className="font-bold text-slate-900 tabular-nums">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EngineBarChart({
  data,
  xKey,
  bars,
  emptyLabel = 'No records for this period',
}: {
  data: any[];
  xKey: string;
  bars: Array<{ key: string; label: string; color: string }>;
  emptyLabel?: string;
}) {
  if (!data || data.length === 0) {
    return <p className="text-xs text-slate-400 py-10 text-center">{emptyLabel}</p>;
  }
  return (
    <div className="w-full h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
          <Tooltip />
          {bars.map((b) => (
            <Bar key={b.key} dataKey={b.key} name={b.label} fill={b.color} radius={[6, 6, 0, 0]} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function EngineQuickActions({
  actions,
}: {
  actions: Array<{ label: string; href: string; icon: string }>;
}) {
  const iconMap: Record<string, React.ElementType> = {
    tasks: CheckSquare,
    projects: FolderKanban,
    plus: Plus,
    org: GitBranch,
    finance: CreditCard,
    sales: TrendingUp,
    bell: Bell,
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.map((a) => {
        const Icon = iconMap[a.icon] || ArrowRight;
        return (
          <Link
            key={a.label}
            href={a.href}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-[#0d52b9] border border-slate-200 hover:border-blue-200 text-xs font-semibold transition-all"
          >
            <Icon className="w-3.5 h-3.5" />
            {a.label}
          </Link>
        );
      })}
    </div>
  );
}

export function EngineAnnouncementsList({ items }: { items: any[] }) {
  if (!items || items.length === 0) {
    return <p className="text-xs text-slate-400 py-4 text-center">No announcements posted yet.</p>;
  }
  return (
    <div className="space-y-2.5">
      {items.map((a) => (
        <Link
          key={a.id}
          href="/organization?tab=announcements"
          className="block p-3 rounded-xl bg-slate-50 hover:bg-blue-50/60 border border-slate-100 transition-colors"
        >
          <div className="flex items-center gap-1.5 mb-0.5">
            {a.is_pinned && <Pin className="w-3 h-3 text-[#0d52b9]" />}
            <span className="text-[10px] font-bold uppercase text-[#0d52b9]">{a.category || 'General'}</span>
          </div>
          <p className="text-xs font-bold text-slate-900 truncate">{a.title}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {a.created_by_name || 'Admin'} •{' '}
            {a.created_at ? new Date(a.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : ''}
          </p>
        </Link>
      ))}
    </div>
  );
}

export function EngineActivityList({
  items,
}: {
  items: Array<{ id: number; actor: string; description: string; time: string }>;
}) {
  if (!items || items.length === 0) {
    return <p className="text-xs text-slate-400 py-4 text-center">No recent activity recorded.</p>;
  }
  return (
    <div className="space-y-2.5">
      {items.map((a) => (
        <div key={a.id} className="flex items-start gap-2.5 text-xs">
          <UserAvatar name={a.actor} sizeClass="w-7 h-7 text-[10px]" />
          <div className="min-w-0 flex-1">
            <p className="text-slate-700 leading-snug">
              <strong className="text-slate-900">{a.actor}</strong> {a.description}
            </p>
            <p className="text-[10px] text-slate-400 inline-flex items-center gap-1 mt-0.5">
              <Clock className="w-2.5 h-2.5" />
              {a.time}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function EngineWelcomeBanner({
  user,
  roleLabel,
  range,
  onRangeChange,
  onToggleCustomize,
  customizing,
  onRefresh,
  loading,
}: {
  user: any;
  roleLabel: string;
  range: string;
  onRangeChange: (r: string) => void;
  onToggleCustomize: () => void;
  customizing: boolean;
  onRefresh: () => void;
  loading: boolean;
}) {
  const dateLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="rounded-2xl bg-gradient-to-r from-[#00194b] to-[#0d52b9] text-white p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <UserAvatar
          name={user?.name}
          src={user?.avatar_img}
          sizeClass="w-12 h-12 text-base"
          className="ring-2 ring-white/25"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg sm:text-xl font-bold truncate">
              Welcome back, {user?.name || 'Team Member'}
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-bold uppercase tracking-wider">
              {roleLabel}
            </span>
          </div>
          <p className="text-xs text-blue-100 mt-0.5 inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" />
            {dateLabel}
            {user?.department ? ` • ${user.department}` : ''}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={range}
          onChange={(e) => onRangeChange(e.target.value)}
          className="bg-white/15 text-white border border-white/25 rounded-xl px-3 py-1.5 text-xs font-semibold focus:outline-none cursor-pointer"
        >
          <option value="today" className="text-slate-900">Today</option>
          <option value="week" className="text-slate-900">This Week</option>
          <option value="month" className="text-slate-900">This Month</option>
          <option value="quarter" className="text-slate-900">This Quarter</option>
          <option value="year" className="text-slate-900">This Year</option>
          <option value="all" className="text-slate-900">All Time</option>
        </select>

        <button
          type="button"
          onClick={onToggleCustomize}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
            customizing
              ? 'bg-white text-[#00194b] border-white'
              : 'bg-white/15 text-white border-white/25 hover:bg-white/25'
          }`}
        >
          {customizing ? 'Done Customizing' : 'Customize Layout'}
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading ? 'Syncing...' : 'Refresh'}
        </button>
      </div>
    </div>
  );
}
