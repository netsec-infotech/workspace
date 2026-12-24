'use client';

import React, { useState } from 'react';
import { Repeat, Pause, Play, PlusCircle, Calendar, AlertTriangle, CheckCircle2, Edit3 } from 'lucide-react';
import { showGlobalToast } from '@/components/Header';
import {
  ExpenseCategory,
  ExpenseRecord,
  formatINR,
  formatDate,
  getMonthlyRunRate,
  getCurrentActorName,
} from './types';
import { CategoryBadge, StatusBadge } from './ExpenseBadges';

export default function RecurringTab({
  expenses,
  categories,
  onRefresh,
  onEdit,
  onCreateRecurring,
}: {
  expenses: ExpenseRecord[];
  categories: ExpenseCategory[];
  onRefresh: () => void;
  onEdit: (e: ExpenseRecord) => void;
  onCreateRecurring: () => void;
}) {
  const [busyId, setBusyId] = useState<number | null>(null);

  const recurringItems = expenses.filter((e) => e.recurrence && e.recurrence !== 'One Time');
  const activeItems = recurringItems.filter((e) => e.is_recurring_active !== false);
  const monthlyRunRate = activeItems.reduce((sum, e) => sum + getMonthlyRunRate(Number(e.amount) || 0, e.recurrence), 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const getDueState = (dueStr?: string | null, isActive = true) => {
    if (!isActive || !dueStr) return { label: 'Paused', color: 'text-slate-400', isOverdue: false };
    const due = new Date(dueStr);
    if (isNaN(due.getTime())) return { label: '—', color: 'text-slate-500', isOverdue: false };
    due.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return { label: `${Math.abs(diffDays)}d overdue`, color: 'text-rose-600 font-bold', isOverdue: true };
    if (diffDays === 0) return { label: 'Due today', color: 'text-amber-600 font-bold', isOverdue: true };
    if (diffDays <= 7) return { label: `In ${diffDays}d`, color: 'text-amber-600 font-semibold', isOverdue: false };
    return { label: `In ${diffDays}d`, color: 'text-emerald-600 font-medium', isOverdue: false };
  };

  const overdueCount = activeItems.filter((e) => getDueState(e.next_due_date, true).isOverdue).length;

  const handleToggle = async (item: ExpenseRecord) => {
    try {
      setBusyId(item.id);
      const res = await fetch(`/api/expenses/${item.id}/toggle-recurring`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor: getCurrentActorName() }),
      });
      if (res.ok) {
        const nextActive = item.is_recurring_active === false;
        showGlobalToast(
          nextActive ? 'Schedule Resumed' : 'Schedule Paused',
          `"${item.title}" recurring schedule ${nextActive ? 'resumed' : 'paused'}.`,
          'info'
        );
        onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateNext = async (item: ExpenseRecord) => {
    if (!confirm(`Generate the next pending expense entry for "${item.title}" (${formatINR(item.amount)})?`)) return;
    try {
      setBusyId(item.id);
      const res = await fetch(`/api/expenses/${item.id}/generate-recurring`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor: getCurrentActorName() }),
      });
      const data = await res.json();
      if (res.ok) {
        showGlobalToast(
          'Next Entry Generated',
          `Created expense #${data.expense?.id} for approval. Next due: ${formatDate(data.next_due_date)}.`,
          'success'
        );
        onRefresh();
      } else {
        showGlobalToast('Error', data?.error || 'Could not generate recurring entry.', 'error');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Repeat className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Active Recurring Expenses</p>
            <h3 className="text-lg font-bold text-slate-900">
              {activeItems.length} <span className="text-xs font-medium text-slate-400">/ {recurringItems.length} total</span>
            </h3>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Est. Monthly Commitment</p>
            <h3 className="text-lg font-bold text-slate-900 font-mono">{formatINR(Math.round(monthlyRunRate))}</h3>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex items-center gap-3.5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
            overdueCount > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
          }`}>
            {overdueCount > 0 ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Due / Overdue</p>
            <h3 className="text-lg font-bold text-slate-900">{overdueCount}</h3>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">Recurring Expense Schedules</h3>
            <p className="text-[11px] text-slate-400">Generate upcoming entries on demand, or pause/resume schedules anytime</p>
          </div>
          <button
            type="button"
            onClick={onCreateRecurring}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Add Recurring Expense
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/40 border-b border-slate-100 text-slate-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="px-5 py-3">Expense</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Frequency</th>
                <th className="px-5 py-3 text-right">Amount</th>
                <th className="px-5 py-3">Next Due Date</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recurringItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No recurring expenses configured yet. Add a Monthly, Quarterly, or Yearly expense to track it here.
                  </td>
                </tr>
              ) : (
                recurringItems.map((item) => {
                  const isActive = item.is_recurring_active !== false;
                  const due = getDueState(item.next_due_date, isActive);
                  return (
                    <tr key={item.id} className={`hover:bg-slate-50/70 transition-colors ${!isActive ? 'opacity-65' : ''}`}>
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-slate-900">{item.title}</div>
                        <div className="text-[10px] text-slate-400">
                          {item.vendor_name || item.paid_by} {item.project_client && item.project_client !== '—' ? `• ${item.project_client}` : ''}
                        </div>
                      </td>
                      <td className="px-5 py-3.5"><CategoryBadge category={item.category} categories={categories} /></td>
                      <td className="px-5 py-3.5 text-slate-600 font-medium">{item.department || item.team || '—'}</td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          <Repeat className="w-3 h-3" />
                          {item.recurrence}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono font-bold text-slate-900">{formatINR(item.amount)}</td>
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-800">{formatDate(item.next_due_date)}</div>
                        <div className={`text-[10px] ${due.color}`}>{due.label}</div>
                      </td>
                      <td className="px-5 py-3.5">
                        {isActive ? (
                          <StatusBadge status={item.status} />
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                            Paused
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === item.id || !isActive}
                            onClick={() => handleGenerateNext(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                            title="Generate next pending expense entry"
                          >
                            <PlusCircle className="w-3 h-3" />
                            Generate
                          </button>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleToggle(item)}
                            className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                              isActive
                                ? 'text-amber-600 bg-amber-50 hover:bg-amber-100'
                                : 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100'
                            }`}
                            title={isActive ? 'Pause schedule' : 'Resume schedule'}
                          >
                            {isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(item)}
                            className="p-1.5 rounded-lg text-blue-600 bg-blue-50 hover:bg-blue-100 cursor-pointer"
                            title="Edit recurring expense"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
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
