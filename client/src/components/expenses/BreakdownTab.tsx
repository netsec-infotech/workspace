'use client';

import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { Briefcase, Users, ArrowRight, TrendingUp, Clock, CheckCircle2 } from 'lucide-react';
import { ExpenseRecord, ProjectOption, formatINR, parseBudgetString } from './types';

const BAR_COLORS = ['#2563eb', '#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#64748b'];

interface BreakdownRow {
  label: string;
  count: number;
  total: number;
  pending: number;
  approved: number;
  paid: number;
  rejected: number;
  budget?: number;
  clientName?: string;
}

export default function BreakdownTab({
  mode,
  expenses,
  projects,
  onDrillDown,
}: {
  mode: 'project' | 'department';
  expenses: ExpenseRecord[];
  projects: ProjectOption[];
  onDrillDown: (value: string) => void;
}) {
  const map: Record<string, BreakdownRow> = {};

  for (const e of expenses) {
    const rawKey =
      mode === 'project'
        ? e.project_client && e.project_client !== '—' && e.project_client.trim()
          ? e.project_client.trim()
          : 'Unassigned / General'
        : (e.department || e.team || '').trim() || 'Unassigned';

    if (!map[rawKey]) {
      const matchedProj = mode === 'project' ? projects.find((p) => p.title.toLowerCase() === rawKey.toLowerCase() || (p.client_name && p.client_name.toLowerCase() === rawKey.toLowerCase())) : undefined;
      map[rawKey] = {
        label: rawKey,
        count: 0,
        total: 0,
        pending: 0,
        approved: 0,
        paid: 0,
        rejected: 0,
        budget: matchedProj ? parseBudgetString(matchedProj.budget) : 0,
        clientName: matchedProj?.client_name,
      };
    }

    const row = map[rawKey];
    const amt = Number(e.amount) || 0;
    row.count += 1;
    if (e.status !== 'Rejected') row.total += amt;
    if (e.status === 'Pending') row.pending += amt;
    else if (e.status === 'Approved') row.approved += amt;
    else if (e.status === 'Paid') row.paid += amt;
    else if (e.status === 'Rejected') row.rejected += amt;
  }

  const rows = Object.values(map).sort((a, b) => b.total - a.total);
  const grandTotal = rows.reduce((s, r) => s + r.total, 0);
  const totalPending = rows.reduce((s, r) => s + r.pending, 0);
  const totalPaid = rows.reduce((s, r) => s + r.paid, 0);
  const topRow = rows[0];

  const chartData = rows.slice(0, 8).map((r) => ({
    name: r.label.length > 18 ? `${r.label.slice(0, 16)}…` : r.label,
    fullName: r.label,
    total: Math.round(r.total),
  }));

  const isProject = mode === 'project';

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            {isProject ? <Briefcase className="w-5 h-5" /> : <Users className="w-5 h-5" />}
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">
              Active {isProject ? 'Projects' : 'Departments'}
            </p>
            <h3 className="text-lg font-bold text-slate-900">{rows.length}</h3>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500">Highest Spend</p>
            <h3 className="text-sm font-bold text-slate-900 truncate">{topRow ? topRow.label : '—'}</h3>
            <p className="text-[11px] font-mono font-bold text-indigo-700">{topRow ? formatINR(topRow.total) : '₹0'}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Pending Approval</p>
            <h3 className="text-lg font-bold text-slate-900 font-mono">{formatINR(totalPending)}</h3>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Paid / Settled</p>
            <h3 className="text-lg font-bold text-slate-900 font-mono">{formatINR(totalPaid)}</h3>
          </div>
        </div>
      </div>

      {/* Chart */}
      {chartData.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">
              {isProject ? 'Project-wise Expense Distribution' : 'Department-wise Expense Distribution'}
            </h3>
            <p className="text-[11px] text-slate-400">Excludes rejected expenses &bull; Top {chartData.length} shown</p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `₹${(v / 1000).toFixed(0)}k` : `₹${v}`)}
                />
                <Tooltip
                  formatter={(value: any) => [formatINR(Number(value)), 'Total Spend']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                    boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                  }}
                />
                <Bar dataKey="total" radius={[8, 8, 0, 0]} maxBarSize={48}>
                  {chartData.map((_, i) => (
                    <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Breakdown Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            {isProject ? 'Project Expense Breakdown' : 'Department Expense Breakdown'}
          </h3>
          <span className="text-xs font-mono font-bold text-slate-800">Total: {formatINR(grandTotal)}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/40 border-b border-slate-100 text-slate-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="px-5 py-3">{isProject ? 'Project / Client' : 'Department'}</th>
                <th className="px-5 py-3 text-right">Records</th>
                {isProject && <th className="px-5 py-3 text-right">Budget</th>}
                <th className="px-5 py-3 text-right">Pending</th>
                <th className="px-5 py-3 text-right">Approved</th>
                <th className="px-5 py-3 text-right">Paid</th>
                <th className="px-5 py-3 text-right">Total Spend</th>
                <th className="px-5 py-3 w-40">Share</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={isProject ? 9 : 8} className="py-10 text-center text-slate-400">
                    No expense records found.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => {
                  const share = grandTotal > 0 ? Math.round((r.total / grandTotal) * 100) : 0;
                  const budgetPct = r.budget && r.budget > 0 ? Math.min(100, Math.round((r.total / r.budget) * 100)) : 0;
                  return (
                    <tr key={r.label} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-slate-900">{r.label}</div>
                        {isProject && r.clientName && r.clientName !== r.label && (
                          <div className="text-[10px] text-slate-400">{r.clientName}</div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-slate-700">{r.count}</td>
                      {isProject && (
                        <td className="px-5 py-3.5 text-right font-mono text-slate-600">
                          {r.budget && r.budget > 0 ? (
                            <div>
                              <div>{formatINR(r.budget)}</div>
                              <div className={`text-[10px] font-bold ${r.total > r.budget ? 'text-rose-600' : 'text-emerald-600'}`}>
                                {budgetPct}% used
                              </div>
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                      <td className="px-5 py-3.5 text-right font-mono text-amber-700">{formatINR(r.pending)}</td>
                      <td className="px-5 py-3.5 text-right font-mono text-blue-700">{formatINR(r.approved)}</td>
                      <td className="px-5 py-3.5 text-right font-mono text-emerald-700">{formatINR(r.paid)}</td>
                      <td className="px-5 py-3.5 text-right font-mono font-extrabold text-slate-900">{formatINR(r.total)}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${share}%`, backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                            />
                          </div>
                          <span className="text-[11px] font-mono font-semibold text-slate-600 w-9 text-right">{share}%</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDrillDown(r.label)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold cursor-pointer"
                        >
                          View <ArrowRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
