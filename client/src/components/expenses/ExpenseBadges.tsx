'use client';

import React from 'react';
import { Clock, CheckCircle2, XCircle, Check, Repeat, UserCheck, Building2 } from 'lucide-react';
import { ExpenseCategory, ExpenseStatus, getCategoryVisuals } from './types';

export function StatusBadge({ status }: { status: ExpenseStatus }) {
  if (status === 'Pending') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
        <Clock className="w-3 h-3 text-amber-600" />
        Pending
      </span>
    );
  }
  if (status === 'Approved') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 text-blue-600" />
        Approved
      </span>
    );
  }
  if (status === 'Rejected') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
        <XCircle className="w-3 h-3 text-rose-600" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
      <Check className="w-3 h-3 text-emerald-600 stroke-[3]" />
      Paid
    </span>
  );
}

export function CategoryBadge({
  category,
  categories,
}: {
  category: string;
  categories: ExpenseCategory[];
}) {
  const { Icon, colors } = getCategoryVisuals(category, categories);
  return (
    <div className="inline-flex items-center gap-2 whitespace-nowrap">
      <div className={`w-6 h-6 rounded-md ${colors.bg} ${colors.text} flex items-center justify-center shrink-0 border ${colors.border}`}>
        <Icon className="w-3.5 h-3.5" />
      </div>
      <span className="text-xs font-semibold text-slate-800">{category}</span>
    </div>
  );
}

export function TypeBadge({ type }: { type?: string }) {
  if (type === 'Employee Claim') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">
        <UserCheck className="w-2.5 h-2.5" />
        Claim
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
      <Building2 className="w-2.5 h-2.5" />
      Company
    </span>
  );
}

export function RecurrenceBadge({ recurrence, active = true }: { recurrence?: string; active?: boolean }) {
  if (!recurrence || recurrence === 'One Time') return null;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap ${
        active
          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
          : 'bg-slate-100 text-slate-500 border-slate-200'
      }`}
    >
      <Repeat className="w-2.5 h-2.5" />
      {recurrence}
      {!active && ' (Paused)'}
    </span>
  );
}
