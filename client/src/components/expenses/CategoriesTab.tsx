'use client';

import React, { useState } from 'react';
import { Plus, Edit3, Trash2, X, ArrowRight, Check } from 'lucide-react';
import { showGlobalToast } from '@/components/Header';
import {
  ExpenseCategory,
  CATEGORY_ICON_MAP,
  CATEGORY_COLOR_MAP,
  formatINR,
} from './types';

interface CategoriesTabProps {
  categories: ExpenseCategory[];
  onRefresh: () => void;
  onFilterByCategory: (categoryName: string) => void;
}

const ICON_OPTIONS = ['wallet', 'laptop', 'server', 'building', 'megaphone', 'plane', 'tag', 'card', 'users', 'briefcase', 'shield', 'zap'];
const COLOR_OPTIONS = ['emerald', 'indigo', 'cyan', 'blue', 'rose', 'amber', 'purple', 'slate'];

export default function CategoriesTab({
  categories,
  onRefresh,
  onFilterByCategory,
}: CategoriesTabProps) {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ExpenseCategory | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    icon: 'tag',
    color: 'blue',
    monthly_budget: '',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', description: '', icon: 'tag', color: 'blue', monthly_budget: '' });
    setShowModal(true);
  };

  const openEdit = (cat: ExpenseCategory) => {
    setEditing(cat);
    setForm({
      name: cat.name,
      description: cat.description || '',
      icon: cat.icon || 'tag',
      color: cat.color || 'blue',
      monthly_budget: cat.monthly_budget ? String(cat.monthly_budget) : '',
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showGlobalToast('Validation Error', 'Category name is required.', 'error');
      return;
    }
    try {
      setIsSaving(true);
      const url = editing ? `/api/expenses/categories/${editing.id}` : '/api/expenses/categories';
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          description: form.description.trim(),
          icon: form.icon,
          color: form.color,
          monthly_budget: parseFloat(form.monthly_budget) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showGlobalToast('Error', data?.error || 'Could not save category.', 'error');
        return;
      }
      showGlobalToast(
        editing ? 'Category Updated' : 'Category Created',
        `"${form.name.trim()}" saved successfully.`,
        'success'
      );
      setShowModal(false);
      onRefresh();
    } catch {
      showGlobalToast('Connection Error', 'Failed to reach server.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (cat: ExpenseCategory) => {
    if (!confirm(`Delete expense category "${cat.name}"?`)) return;
    try {
      const res = await fetch(`/api/expenses/categories/${cat.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        showGlobalToast('Cannot Delete', data?.error || 'Category is currently in use.', 'warning');
        return;
      }
      showGlobalToast('Category Deleted', `"${cat.name}" removed.`, 'success');
      onRefresh();
    } catch {
      showGlobalToast('Error', 'Could not delete category.', 'error');
    }
  };

  const totalBudget = categories.reduce((s, c) => s + (Number(c.monthly_budget) || 0), 0);
  const totalSpent = categories.reduce((s, c) => s + (Number(c.total_spent) || 0), 0);

  return (
    <div className="space-y-5">
      {/* Header strip */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Expense Categories</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {categories.length} categories configured &bull; Total Budget: <span className="font-bold text-slate-800">{formatINR(totalBudget)}</span> &bull; Total Spent: <span className="font-bold text-blue-700">{formatINR(totalSpent)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm shadow-blue-500/20 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </button>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {categories.map((cat) => {
          const IconComp = CATEGORY_ICON_MAP[cat.icon] || CATEGORY_ICON_MAP.tag;
          const colors = CATEGORY_COLOR_MAP[cat.color] || CATEGORY_COLOR_MAP.blue;
          const spent = Number(cat.total_spent) || 0;
          const budget = Number(cat.monthly_budget) || 0;
          const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
          const isOver = budget > 0 && spent > budget;

          return (
            <div
              key={cat.id}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col justify-between gap-4 hover:shadow-md transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className={`w-11 h-11 rounded-xl ${colors.bg} ${colors.text} border ${colors.border} flex items-center justify-center shrink-0`}>
                    <IconComp className="w-5 h-5" />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(cat)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                      title="Edit Category"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(cat)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete Category"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900">{cat.name}</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 min-h-[30px]">
                    {cat.description || 'General expense category'}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11px] font-medium text-slate-400">Total Spent</span>
                    <span className="text-sm font-extrabold text-slate-900 font-mono">{formatINR(spent)}</span>
                  </div>
                  {budget > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className={isOver ? 'text-rose-600 font-bold' : 'text-slate-400'}>
                          {isOver ? 'Over budget!' : `${pct}% of budget`}
                        </span>
                        <span className="text-slate-500 font-mono">{formatINR(budget)}</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${isOver ? 'bg-rose-500' : colors.bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-[11px] font-semibold text-slate-500">
                  {cat.expense_count || 0} record{(cat.expense_count || 0) === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  onClick={() => onFilterByCategory(cat.name)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  View Expenses <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Reference Table matching requested specification */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Category Summary Table</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/50 border-b border-slate-100 text-slate-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Examples / Description</th>
                <th className="px-5 py-3 text-right">Records</th>
                <th className="px-5 py-3 text-right">Monthly Budget</th>
                <th className="px-5 py-3 text-right">Pending</th>
                <th className="px-5 py-3 text-right">Total Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((cat) => {
                const IconComp = CATEGORY_ICON_MAP[cat.icon] || CATEGORY_ICON_MAP.tag;
                const colors = CATEGORY_COLOR_MAP[cat.color] || CATEGORY_COLOR_MAP.blue;
                return (
                  <tr key={cat.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3">
                      <div className="inline-flex items-center gap-2">
                        <div className={`w-6 h-6 rounded-md ${colors.bg} ${colors.text} flex items-center justify-center`}>
                          <IconComp className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-bold text-slate-900">{cat.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{cat.description || '—'}</td>
                    <td className="px-5 py-3 text-right font-mono text-slate-700">{cat.expense_count || 0}</td>
                    <td className="px-5 py-3 text-right font-mono text-slate-700">{formatINR(cat.monthly_budget)}</td>
                    <td className="px-5 py-3 text-right font-mono text-amber-700 font-semibold">{formatINR(cat.pending_amount)}</td>
                    <td className="px-5 py-3 text-right font-mono font-bold text-slate-900">{formatINR(cat.total_spent)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Category Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs cursor-pointer" onClick={() => setShowModal(false)} />
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {editing ? 'Edit Expense Category' : 'Add Expense Category'}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Category Name <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Legal & Compliance"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Examples / Description</label>
                <input
                  type="text"
                  placeholder="e.g., Audit fees, lawyer retainers, filings"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Monthly Budget (INR)</label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  placeholder="e.g., 50000"
                  value={form.monthly_budget}
                  onChange={(e) => setForm({ ...form, monthly_budget: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Icon</label>
                <div className="grid grid-cols-6 gap-2">
                  {ICON_OPTIONS.map((key) => {
                    const IC = CATEGORY_ICON_MAP[key];
                    return (
                      <button
                        type="button"
                        key={key}
                        onClick={() => setForm({ ...form, icon: key })}
                        className={`h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-all ${
                          form.icon === key
                            ? 'bg-blue-50 border-blue-500 text-blue-600 ring-2 ring-blue-500/20'
                            : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        <IC className="w-4 h-4" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Color Theme</label>
                <div className="flex items-center gap-2 flex-wrap">
                  {COLOR_OPTIONS.map((c) => {
                    const col = CATEGORY_COLOR_MAP[c];
                    return (
                      <button
                        type="button"
                        key={c}
                        onClick={() => setForm({ ...form, color: c })}
                        className={`w-7 h-7 rounded-full ${col.bar} flex items-center justify-center cursor-pointer transition-transform ${
                          form.color === c ? 'ring-2 ring-offset-2 ring-slate-400 scale-110' : 'opacity-80 hover:opacity-100'
                        }`}
                      >
                        {form.color === c && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
              >
                {isSaving ? 'Saving...' : editing ? 'Update Category' : 'Create Category'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
