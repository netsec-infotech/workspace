'use client';

import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Circle,
  Calendar,
  User,
  ListChecks,
} from 'lucide-react';
import { EligibleEmployee } from './EmployeeMultiSelect';

export interface DraftChecklistItem {
  id: string;
  title: string;
  assignee_id: number | null;
  due_date: string;
  is_completed: boolean;
}

export interface DraftChecklist {
  id: string;
  title: string;
  items: DraftChecklistItem[];
}

export function calcChecklistProgress(checklists: DraftChecklist[]): number {
  const all = checklists.flatMap((c) => c.items.filter((i) => i.title.trim().length > 0));
  if (all.length === 0) return 0;
  const done = all.filter((i) => i.is_completed).length;
  return Math.round((done / all.length) * 100);
}

interface ChecklistBuilderProps {
  checklists: DraftChecklist[];
  onChange: (next: DraftChecklist[]) => void;
  employees: EligibleEmployee[];
  compact?: boolean;
  hideAddHeader?: boolean;
}

export default function ChecklistBuilder({
  checklists,
  onChange,
  employees,
  compact = false,
  hideAddHeader = false,
}: ChecklistBuilderProps) {
  const [draftItemText, setDraftItemText] = useState<Record<string, string>>({});

  const addChecklist = () => {
    const newCl: DraftChecklist = {
      id: `cl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Checklist ${checklists.length + 1}`,
      items: [],
    };
    onChange([...checklists, newCl]);
  };

  const updateChecklistTitle = (clId: string, title: string) => {
    onChange(checklists.map((c) => (c.id === clId ? { ...c, title } : c)));
  };

  const removeChecklist = (clId: string) => {
    onChange(checklists.filter((c) => c.id !== clId));
  };

  const addItem = (clId: string) => {
    const text = (draftItemText[clId] || '').trim();
    const newItem: DraftChecklistItem = {
      id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: text || '',
      assignee_id: null,
      due_date: '',
      is_completed: false,
    };
    onChange(
      checklists.map((c) =>
        c.id === clId ? { ...c, items: [...c.items, newItem] } : c
      )
    );
    setDraftItemText((p) => ({ ...p, [clId]: '' }));
  };

  const updateItem = (
    clId: string,
    itemId: string,
    patch: Partial<DraftChecklistItem>
  ) => {
    onChange(
      checklists.map((c) =>
        c.id === clId
          ? {
              ...c,
              items: c.items.map((it) =>
                it.id === itemId ? { ...it, ...patch } : it
              ),
            }
          : c
      )
    );
  };

  const removeItem = (clId: string, itemId: string) => {
    onChange(
      checklists.map((c) =>
        c.id === clId
          ? { ...c, items: c.items.filter((it) => it.id !== itemId) }
          : c
      )
    );
  };

  const moveItem = (clId: string, idx: number, dir: -1 | 1) => {
    onChange(
      checklists.map((c) => {
        if (c.id !== clId) return c;
        const target = idx + dir;
        if (target < 0 || target >= c.items.length) return c;
        const nextItems = [...c.items];
        const [moved] = nextItems.splice(idx, 1);
        nextItems.splice(target, 0, moved);
        return { ...c, items: nextItems };
      })
    );
  };

  return (
    <div className="space-y-3">
      {!hideAddHeader && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
            <ListChecks className="w-3.5 h-3.5 text-[#7157DB]" />
            <span>Checklists ({checklists.length})</span>
          </div>
          <button
            type="button"
            onClick={addChecklist}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-purple-50 text-[#7157DB] hover:bg-purple-100 border border-[#7157DB]/20 transition-colors"
          >
            <Plus className="w-3 h-3" /> Add Checklist
          </button>
        </div>
      )}

      {checklists.map((cl) => {
        const total = cl.items.length;
        const done = cl.items.filter((i) => i.is_completed).length;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;

        return (
          <div
            key={cl.id}
            className={`rounded-xl border border-slate-200 bg-slate-50/60 ${
              compact ? 'p-3 space-y-2' : 'p-4 space-y-3'
            }`}
          >
            {/* Checklist Header */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={cl.title}
                onChange={(e) => updateChecklistTitle(cl.id, e.target.value)}
                placeholder="Checklist title (e.g. Frontend Development)"
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-transparent bg-transparent hover:bg-white hover:border-slate-200 focus:bg-white focus:border-[#7157DB] focus:outline-none text-xs font-bold text-[#101526]"
              />
              <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap">
                {done}/{total} ({pct}%)
              </span>
              <button
                type="button"
                onClick={() => removeChecklist(cl.id)}
                title="Remove checklist"
                className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC4545] hover:bg-rose-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Mini progress bar */}
            <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7157DB] to-[#36C8AE] transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>

            {/* Items */}
            <div className="space-y-1.5">
              {cl.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 md:grid-cols-[auto_1fr_180px_140px_auto] items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200/80"
                >
                  <button
                    type="button"
                    onClick={() =>
                      updateItem(cl.id, item.id, { is_completed: !item.is_completed })
                    }
                    className="text-slate-400 hover:text-[#16A58A] transition-colors justify-self-start"
                    title={item.is_completed ? 'Mark incomplete' : 'Mark complete'}
                  >
                    {item.is_completed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#16A58A]" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </button>

                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) =>
                      updateItem(cl.id, item.id, { title: e.target.value })
                    }
                    placeholder="Checklist item title..."
                    className={`w-full text-xs bg-transparent focus:outline-none ${
                      item.is_completed ? 'line-through text-slate-400' : 'text-slate-800'
                    }`}
                  />

                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                    <User className="w-3 h-3 text-slate-400 shrink-0" />
                    <select
                      value={item.assignee_id ?? ''}
                      onChange={(e) =>
                        updateItem(cl.id, item.id, {
                          assignee_id: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-full bg-transparent text-[11px] text-slate-700 focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                    <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                    <input
                      type="date"
                      value={item.due_date}
                      onChange={(e) =>
                        updateItem(cl.id, item.id, { due_date: e.target.value })
                      }
                      className="w-full bg-transparent text-[11px] text-slate-700 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-0.5 justify-self-end">
                    <button
                      type="button"
                      onClick={() => moveItem(cl.id, idx, -1)}
                      disabled={idx === 0}
                      title="Move up"
                      className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(cl.id, idx, 1)}
                      disabled={idx === cl.items.length - 1}
                      title="Move down"
                      className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(cl.id, item.id)}
                      title="Remove item"
                      className="p-1 rounded text-slate-400 hover:text-[#DC4545] hover:bg-rose-50"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Quick Add Item Row */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={draftItemText[cl.id] || ''}
                onChange={(e) =>
                  setDraftItemText((p) => ({ ...p, [cl.id]: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addItem(cl.id);
                  }
                }}
                placeholder="Type checklist item and press Enter or click Add Item..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#7157DB]"
              />
              <button
                type="button"
                onClick={() => addItem(cl.id)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-slate-200 text-[#101526] hover:border-[#7157DB] hover:text-[#7157DB] transition-colors shrink-0"
              >
                <Plus className="w-3 h-3" /> Add Item
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
