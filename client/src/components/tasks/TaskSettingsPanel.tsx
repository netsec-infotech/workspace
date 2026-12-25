'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Lock,
  Check,
  X,
  Tag,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import { apiJson } from '@/lib/api';
import { showGlobalToast } from '@/components/Header';

interface StatusRow {
  id: number;
  status_key: string;
  label: string;
  description?: string;
  color: string;
  category: string;
  position: number;
  is_active: boolean;
  is_system: boolean;
  is_closed: boolean;
  task_count: number;
}

interface LabelRow {
  id: number;
  name: string;
  description?: string;
  color: string;
  is_active: boolean;
  task_count: number;
}

interface TaskSettingsPanelProps {
  onRefreshParent: () => void;
}

export default function TaskSettingsPanel({ onRefreshParent }: TaskSettingsPanelProps) {
  const [statuses, setStatuses] = useState<StatusRow[]>([]);
  const [labels, setLabels] = useState<LabelRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusSearch, setStatusSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [labelSearch, setLabelSearch] = useState('');
  const [labelFilter, setLabelFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Status form state
  const [showStatusForm, setShowStatusForm] = useState(false);
  const [editingStatus, setEditingStatus] = useState<StatusRow | null>(null);
  const [stLabel, setStLabel] = useState('');
  const [stDesc, setStDesc] = useState('');
  const [stColor, setStColor] = useState('#7157DB');
  const [stCategory, setStCategory] = useState('active');
  const [stPos, setStPos] = useState('10');

  // Safe status delete modal
  const [deletingStatus, setDeletingStatus] = useState<StatusRow | null>(null);
  const [replacementKey, setReplacementKey] = useState('');

  // Label form state
  const [showLabelForm, setShowLabelForm] = useState(false);
  const [editingLabel, setEditingLabel] = useState<LabelRow | null>(null);
  const [lblName, setLblName] = useState('');
  const [lblDesc, setLblDesc] = useState('');
  const [lblColor, setLblColor] = useState('#7157DB');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, lRes] = await Promise.all([
        apiJson<StatusRow[]>('/api/tasks/config/statuses'),
        apiJson<LabelRow[]>('/api/tasks/config/labels'),
      ]);
      setStatuses(Array.isArray(sRes) ? sRes : []);
      setLabels(Array.isArray(lRes) ? lRes : []);
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to load task settings', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredStatuses = useMemo(() => {
    return statuses.filter((s) => {
      if (statusFilter === 'active' && !s.is_active) return false;
      if (statusFilter === 'inactive' && s.is_active) return false;
      const q = statusSearch.trim().toLowerCase();
      if (!q) return true;
      return `${s.label} ${s.status_key} ${s.description || ''}`.toLowerCase().includes(q);
    });
  }, [statuses, statusSearch, statusFilter]);

  const filteredLabels = useMemo(() => {
    return labels.filter((l) => {
      if (labelFilter === 'active' && !l.is_active) return false;
      if (labelFilter === 'inactive' && l.is_active) return false;
      const q = labelSearch.trim().toLowerCase();
      if (!q) return true;
      return `${l.name} ${l.description || ''}`.toLowerCase().includes(q);
    });
  }, [labels, labelSearch, labelFilter]);

  // Status actions
  const openAddStatus = () => {
    setEditingStatus(null);
    setStLabel('');
    setStDesc('');
    setStColor('#7157DB');
    setStCategory('active');
    setStPos(String(statuses.length + 1));
    setShowStatusForm(true);
  };

  const openEditStatus = (s: StatusRow) => {
    setEditingStatus(s);
    setStLabel(s.label);
    setStDesc(s.description || '');
    setStColor(s.color || '#7157DB');
    setStCategory(s.category || 'active');
    setStPos(String(s.position ?? 0));
    setShowStatusForm(true);
  };

  const saveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stLabel.trim()) return;
    try {
      if (editingStatus) {
        await apiJson(`/api/tasks/config/statuses/${editingStatus.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            label: stLabel.trim(),
            description: stDesc.trim(),
            color: stColor,
            category: stCategory,
            position: Number(stPos || 0),
          }),
        });
        showGlobalToast('Status Updated', `"${stLabel.trim()}" saved.`, 'success');
      } else {
        await apiJson('/api/tasks/config/statuses', {
          method: 'POST',
          body: JSON.stringify({
            label: stLabel.trim(),
            description: stDesc.trim(),
            color: stColor,
            category: stCategory,
          }),
        });
        showGlobalToast('Status Created', `"${stLabel.trim()}" added.`, 'success');
      }
      setShowStatusForm(false);
      await loadAll();
      onRefreshParent();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to save status', 'error');
    }
  };

  const toggleStatusActive = async (s: StatusRow) => {
    try {
      await apiJson(`/api/tasks/config/statuses/${s.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !s.is_active }),
      });
      await loadAll();
      onRefreshParent();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to toggle status', 'error');
    }
  };

  const confirmDeleteStatus = async () => {
    if (!deletingStatus) return;
    try {
      const url = replacementKey
        ? `/api/tasks/config/statuses/${deletingStatus.id}?replacement_status_key=${encodeURIComponent(replacementKey)}`
        : `/api/tasks/config/statuses/${deletingStatus.id}`;
      await apiJson(url, { method: 'DELETE' });
      showGlobalToast('Status Deleted', `"${deletingStatus.label}" removed safely.`, 'success');
      setDeletingStatus(null);
      setReplacementKey('');
      await loadAll();
      onRefreshParent();
    } catch (err: any) {
      showGlobalToast('Delete Blocked', err.message || 'Failed to delete status', 'error');
    }
  };

  // Label actions
  const openAddLabel = () => {
    setEditingLabel(null);
    setLblName('');
    setLblDesc('');
    setLblColor('#7157DB');
    setShowLabelForm(true);
  };

  const openEditLabel = (l: LabelRow) => {
    setEditingLabel(l);
    setLblName(l.name);
    setLblDesc(l.description || '');
    setLblColor(l.color || '#7157DB');
    setShowLabelForm(true);
  };

  const saveLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lblName.trim()) return;
    try {
      if (editingLabel) {
        await apiJson(`/api/tasks/config/labels/${editingLabel.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: lblName.trim(),
            description: lblDesc.trim(),
            color: lblColor,
          }),
        });
        showGlobalToast('Label Updated', `"${lblName.trim()}" updated across tasks.`, 'success');
      } else {
        await apiJson('/api/tasks/config/labels', {
          method: 'POST',
          body: JSON.stringify({
            name: lblName.trim(),
            description: lblDesc.trim(),
            color: lblColor,
          }),
        });
        showGlobalToast('Label Created', `"${lblName.trim()}" added.`, 'success');
      }
      setShowLabelForm(false);
      await loadAll();
      onRefreshParent();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to save label', 'error');
    }
  };

  const toggleLabelActive = async (l: LabelRow) => {
    try {
      await apiJson(`/api/tasks/config/labels/${l.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !l.is_active }),
      });
      await loadAll();
      onRefreshParent();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to toggle label', 'error');
    }
  };

  const deleteLabel = async (l: LabelRow) => {
    const msg =
      l.task_count > 0
        ? `Label "${l.name}" is used by ${l.task_count} task(s). Delete it and remove it from those tasks?`
        : `Delete custom label "${l.name}"?`;
    if (!confirm(msg)) return;
    try {
      await apiJson(`/api/tasks/config/labels/${l.id}`, { method: 'DELETE' });
      showGlobalToast('Label Deleted', `"${l.name}" removed.`, 'success');
      await loadAll();
      onRefreshParent();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to delete label', 'error');
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-xs text-slate-400">
        Loading Task Settings...
      </div>
    );
  }

  return (
    <div className="space-y-6 text-xs">
      {/* A. STATUS MANAGEMENT */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#2E1A47] text-white flex items-center justify-center">
              <Layers className="w-4 h-4 text-[#36C8AE]" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#101526]">Status Management</h2>
              <p className="text-[11px] text-slate-500">
                Manage custom statuses, workflow positions, colors, and active states
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={statusSearch}
                onChange={(e) => setStatusSearch(e.target.value)}
                placeholder="Search statuses..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#7157DB]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white"
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <button
              type="button"
              onClick={openAddStatus}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#7157DB] hover:bg-[#5E44C7] text-white font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Status
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5">Position</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Tasks Using</th>
                <th className="px-4 py-2.5">State</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStatuses.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                      <div>
                        <div className="font-bold text-[#101526]">{s.label}</div>
                        <div className="font-mono text-[10px] text-slate-400">{s.status_key}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-500 max-w-[240px] truncate">{s.description || '—'}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-700">{s.position}</td>
                  <td className="px-4 py-2.5">
                    {s.is_system ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                        <Lock className="w-2.5 h-2.5" /> System
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-purple-50 text-[#7157DB] text-[10px] font-bold">
                        Custom
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-bold text-[#101526]">{s.task_count}</td>
                  <td className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => toggleStatusActive(s)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        s.is_active
                          ? 'bg-emerald-50 text-[#16A58A] border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {s.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditStatus(s)}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
                        title="Edit status"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={s.is_system}
                        onClick={() => {
                          setDeletingStatus(s);
                          setReplacementKey('');
                        }}
                        className="p-1.5 rounded-lg border border-rose-200 text-[#DC4545] hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed"
                        title={s.is_system ? 'System status cannot be deleted' : 'Delete status'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* B. LABELS MANAGEMENT */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#16A58A] text-white flex items-center justify-center">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#101526]">Labels Management</h2>
              <p className="text-[11px] text-slate-500">
                Create reusable custom labels for tasks, subtasks, and filtering
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={labelSearch}
                onChange={(e) => setLabelSearch(e.target.value)}
                placeholder="Search labels..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#7157DB]"
              />
            </div>
            <select
              value={labelFilter}
              onChange={(e) => setLabelFilter(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white"
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <button
              type="button"
              onClick={openAddLabel}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#16A58A] hover:bg-[#128973] text-white font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Label
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="px-4 py-2.5">Label</th>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5">Tasks Using</th>
                <th className="px-4 py-2.5">State</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLabels.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No labels match your filter.
                  </td>
                </tr>
              ) : (
                filteredLabels.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5">
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-white font-semibold text-[11px]"
                        style={{ backgroundColor: l.color }}
                      >
                        {l.name}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{l.description || '—'}</td>
                    <td className="px-4 py-2.5 font-bold text-[#101526]">{l.task_count}</td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleLabelActive(l)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          l.is_active
                            ? 'bg-emerald-50 text-[#16A58A] border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {l.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditLabel(l)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
                          title="Edit label"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteLabel(l)}
                          className="p-1.5 rounded-lg border border-rose-200 text-[#DC4545] hover:bg-rose-50"
                          title="Delete label"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* STATUS FORM MODAL */}
      {showStatusForm && (
        <div className="fixed inset-0 z-[130] bg-[#101526]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={saveStatus} className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-[#101526]">{editingStatus ? 'Edit Status' : 'Add Custom Status'}</h3>
              <button type="button" onClick={() => setShowStatusForm(false)} className="p-1 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status Name *</label>
              <input required value={stLabel} onChange={(e) => setStLabel(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Description</label>
              <input value={stDesc} onChange={(e) => setStDesc(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Color</label>
                <input type="color" value={stColor} onChange={(e) => setStColor(e.target.value)} className="w-full h-9 rounded-lg border border-slate-200 cursor-pointer" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Category</label>
                <select value={stCategory} onChange={(e) => setStCategory(e.target.value)} className="w-full px-2 py-2 rounded-xl border border-slate-200 bg-slate-50">
                  <option value="todo">To Do</option>
                  <option value="active">Active</option>
                  <option value="done">Done</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Order</label>
                <input type="number" value={stPos} onChange={(e) => setStPos(e.target.value)} className="w-full px-2 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowStatusForm(false)} className="px-3.5 py-2 rounded-xl border border-slate-200 font-semibold">Cancel</button>
              <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#7157DB] text-white font-semibold"><Check className="w-3.5 h-3.5" /> Save Status</button>
            </div>
          </form>
        </div>
      )}

      {/* SAFE DELETE STATUS MODAL */}
      {deletingStatus && (
        <div className="fixed inset-0 z-[130] bg-[#101526]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-3">
            <div className="flex items-center gap-2 text-[#DC4545] font-bold text-sm">
              <AlertTriangle className="w-4 h-4" /> Delete Status &quot;{deletingStatus.label}&quot;
            </div>
            {deletingStatus.task_count > 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-600">
                  This status is currently used by <strong>{deletingStatus.task_count}</strong> task(s). Select a replacement status before deleting:
                </p>
                <select
                  value={replacementKey}
                  onChange={(e) => setReplacementKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="">Select replacement status...</option>
                  {statuses
                    .filter((s) => s.id !== deletingStatus.id && s.is_active)
                    .map((s) => (
                      <option key={s.id} value={s.status_key}>{s.label}</option>
                    ))}
                </select>
              </div>
            ) : (
              <p className="text-xs text-slate-600">No tasks currently use this status. Confirm deletion?</p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDeletingStatus(null)} className="px-3.5 py-2 rounded-xl border border-slate-200 font-semibold">Cancel</button>
              <button
                type="button"
                disabled={deletingStatus.task_count > 0 && !replacementKey}
                onClick={confirmDeleteStatus}
                className="px-4 py-2 rounded-xl bg-[#DC4545] text-white font-semibold disabled:opacity-40"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LABEL FORM MODAL */}
      {showLabelForm && (
        <div className="fixed inset-0 z-[130] bg-[#101526]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={saveLabel} className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-[#101526]">{editingLabel ? 'Edit Label' : 'Add Custom Label'}</h3>
              <button type="button" onClick={() => setShowLabelForm(false)} className="p-1 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Label Name *</label>
              <input required value={lblName} onChange={(e) => setLblName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Description</label>
              <input value={lblDesc} onChange={(e) => setLblDesc(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Color</label>
              <input type="color" value={lblColor} onChange={(e) => setLblColor(e.target.value)} className="w-full h-9 rounded-lg border border-slate-200 cursor-pointer" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowLabelForm(false)} className="px-3.5 py-2 rounded-xl border border-slate-200 font-semibold">Cancel</button>
              <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#16A58A] text-white font-semibold"><Check className="w-3.5 h-3.5" /> Save Label</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
