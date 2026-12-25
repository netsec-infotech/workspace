'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Search,
  CheckCircle2,
  Eye,
  Plus,
  Trash2,
  X,
  RefreshCw,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import { apiJson } from '@/lib/api';
import { showGlobalToast } from '@/components/Header';
import { isSuperAdmin } from '@/utils/rbac';
import type { OrgPolicy } from './types';

function canManagePolicies(user: any): boolean {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  const r = String(user.role || '').trim().toLowerCase();
  return r === 'admin' || r === 'administrator' || r === 'hr manager' || r === 'manager';
}

export default function PoliciesTab({ currentUser }: { currentUser: any }) {
  const canManage = canManagePolicies(currentUser);
  const [policies, setPolicies] = useState<OrgPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPolicy, setSelectedPolicy] = useState<OrgPolicy | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'General',
    version: '1.0',
    effective_date: '',
    content: '',
    requires_acknowledgement: true,
  });

  const loadPolicies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<OrgPolicy[]>('/api/hrms/policies');
      setPolicies(Array.isArray(res) ? res : []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load company policies.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPolicies();
  }, [loadPolicies]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return policies;
    return policies.filter((p) =>
      `${p.title} ${p.category} ${p.content}`.toLowerCase().includes(q)
    );
  }, [policies, searchQuery]);

  const handleAcknowledge = async (policy: OrgPolicy) => {
    try {
      await apiJson(`/api/hrms/policies/${policy.id}/acknowledge`, { method: 'POST' });
      setPolicies((prev) =>
        prev.map((p) =>
          p.id === policy.id
            ? {
                ...p,
                acknowledged_by_me: true,
                acknowledgement_count: (p.acknowledgement_count || 0) + (p.acknowledged_by_me ? 0 : 1),
              }
            : p
        )
      );
      if (selectedPolicy?.id === policy.id) {
        setSelectedPolicy({ ...policy, acknowledged_by_me: true });
      }
      showGlobalToast('Policy Acknowledged', `You acknowledged "${policy.title}".`, 'success');
    } catch (err: any) {
      showGlobalToast('Action Failed', err?.message || 'Could not acknowledge policy.', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSubmitting(true);
    try {
      await apiJson('/api/hrms/policies', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowCreate(false);
      setForm({ title: '', category: 'General', version: '1.0', effective_date: '', content: '', requires_acknowledgement: true });
      await loadPolicies();
      showGlobalToast('Policy Added', 'Company policy saved to HRMS.', 'success');
    } catch (err: any) {
      showGlobalToast('Save Failed', err?.message || 'Could not create policy.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this policy?')) return;
    try {
      await apiJson(`/api/hrms/policies/${id}`, { method: 'DELETE' });
      setPolicies((prev) => prev.filter((p) => p.id !== id));
      showGlobalToast('Deleted', 'Policy removed.', 'info');
    } catch (err: any) {
      showGlobalToast('Delete Failed', err?.message || 'Could not delete policy.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search company policies..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/hrms/policies"
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            HRMS Policies
          </Link>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d52b9] text-white rounded-xl text-xs font-semibold hover:bg-[#093f93] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Policy
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 h-[320px] flex flex-col items-center justify-center gap-3 text-slate-500">
          <RefreshCw className="w-6 h-6 animate-spin text-[#0d52b9]" />
          <p className="text-xs font-medium">Loading policies from HRMS...</p>
        </div>
      ) : error ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
          <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
          <p className="text-xs font-semibold text-slate-700">{error}</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <ShieldCheck className="w-9 h-9 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-700">No policies published yet</p>
          <p className="text-xs text-slate-500 mt-1">
            {canManage
              ? 'Add a policy here or in HRMS Policies to share it across the organization.'
              : 'Published company policies will appear here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#0d52b9] text-[10px] font-bold">
                    {p.category || 'General'}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400">v{p.version || '1.0'}</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">{p.title}</h4>
                <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed">
                  {p.content || 'Click view to inspect this policy.'}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedPolicy(p)}
                  className="inline-flex items-center gap-1 font-semibold text-[#0d52b9] hover:underline cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Read
                </button>

                <div className="flex items-center gap-1.5">
                  {p.acknowledged_by_me ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                      <CheckCircle2 className="w-3 h-3" />
                      Acknowledged
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleAcknowledge(p)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#0d52b9] text-[10px] font-semibold cursor-pointer"
                    >
                      Acknowledge
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                      title="Delete policy"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedPolicy && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#0d52b9]">
                  {selectedPolicy.category} • Version {selectedPolicy.version || '1.0'}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">{selectedPolicy.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPolicy(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto text-xs text-slate-600 leading-relaxed whitespace-pre-line">
              {selectedPolicy.content || 'No detailed content provided.'}
            </div>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-400">
                {selectedPolicy.acknowledgement_count || 0} acknowledgements
              </span>
              <div className="flex items-center gap-2">
                {!selectedPolicy.acknowledged_by_me && (
                  <button
                    type="button"
                    onClick={() => handleAcknowledge(selectedPolicy)}
                    className="px-4 py-2 bg-[#0d52b9] text-white rounded-xl text-xs font-semibold hover:bg-[#093f93] cursor-pointer"
                  >
                    I Acknowledge
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPolicy(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Add Company Policy</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="General">General</option>
                    <option value="Security">Security</option>
                    <option value="HR">HR</option>
                    <option value="Leave">Leave</option>
                    <option value="Finance">Finance</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Version</label>
                  <input
                    type="text"
                    value={form.version}
                    onChange={(e) => setForm({ ...form, version: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Effective</label>
                  <input
                    type="date"
                    value={form.effective_date}
                    onChange={(e) => setForm({ ...form, effective_date: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Policy Content</label>
                <textarea
                  rows={5}
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#0d52b9] text-white rounded-xl font-semibold hover:bg-[#093f93] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Policy'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
