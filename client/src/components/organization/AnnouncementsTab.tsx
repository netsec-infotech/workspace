'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Megaphone,
  Plus,
  Pin,
  Trash2,
  X,
  RefreshCw,
  AlertTriangle,
  Calendar,
} from 'lucide-react';
import { apiJson } from '@/lib/api';
import { showGlobalToast } from '@/components/Header';
import { isSuperAdmin } from '@/utils/rbac';
import type { OrgAnnouncement } from './types';

function canManageAnnouncements(user: any): boolean {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  const r = String(user.role || '').trim().toLowerCase();
  return r === 'admin' || r === 'administrator' || r === 'hr manager' || r === 'manager';
}

function priorityStyle(priority: string) {
  const p = String(priority || '').toLowerCase();
  if (p === 'high' || p === 'urgent') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (p === 'low') return 'bg-slate-100 text-slate-600 border-slate-200';
  return 'bg-blue-50 text-[#0d52b9] border-blue-200';
}

export default function AnnouncementsTab({ currentUser }: { currentUser: any }) {
  const canManage = canManageAnnouncements(currentUser);
  const [items, setItems] = useState<OrgAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    content: '',
    category: 'General',
    priority: 'Normal',
    is_pinned: false,
  });

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<OrgAnnouncement[]>('/api/organization/announcements');
      setItems(Array.isArray(res) ? res : []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load announcements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) return;
    setSubmitting(true);
    try {
      const created = await apiJson<OrgAnnouncement>('/api/organization/announcements', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setItems((prev) => [created, ...prev].sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned)));
      setForm({ title: '', content: '', category: 'General', priority: 'Normal', is_pinned: false });
      setShowCreate(false);
      showGlobalToast('Announcement Published', 'Your announcement is now visible to the organization.', 'success');
    } catch (err: any) {
      showGlobalToast('Publish Failed', err?.message || 'Could not publish announcement.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePin = async (id: number) => {
    try {
      const updated = await apiJson<OrgAnnouncement>(`/api/organization/announcements/${id}/pin`, {
        method: 'PATCH',
      });
      setItems((prev) =>
        prev
          .map((a) => (a.id === id ? updated : a))
          .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.created_at.localeCompare(a.created_at))
      );
    } catch (err: any) {
      showGlobalToast('Update Failed', err?.message || 'Could not update pin state.', 'error');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this announcement?')) return;
    try {
      await apiJson(`/api/organization/announcements/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((a) => a.id !== id));
      showGlobalToast('Deleted', 'Announcement removed.', 'info');
    } catch (err: any) {
      showGlobalToast('Delete Failed', err?.message || 'Could not delete announcement.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0d52b9] flex items-center justify-center">
            <Megaphone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Company Announcements</h3>
            <p className="text-xs text-slate-500">Updates, notices, and important broadcasts across NetSec.</p>
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0d52b9] text-white rounded-xl text-xs font-semibold hover:bg-[#093f93] transition-colors cursor-pointer w-fit"
          >
            <Plus className="w-3.5 h-3.5" />
            New Announcement
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 h-[320px] flex flex-col items-center justify-center gap-3 text-slate-500">
          <RefreshCw className="w-6 h-6 animate-spin text-[#0d52b9]" />
          <p className="text-xs font-medium">Loading announcements...</p>
        </div>
      ) : error ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
          <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
          <p className="text-xs font-semibold text-slate-700">{error}</p>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <Megaphone className="w-9 h-9 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-700">No announcements yet</p>
          <p className="text-xs text-slate-500 mt-1">
            {canManage
              ? 'Publish your first company-wide announcement above.'
              : 'Company announcements posted by leadership will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className={`bg-white rounded-2xl border p-5 shadow-2xs transition-colors ${
                item.is_pinned ? 'border-[#0d52b9]/40 bg-blue-50/20' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {item.is_pinned && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0d52b9] text-white text-[10px] font-bold">
                        <Pin className="w-2.5 h-2.5" />
                        Pinned
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                      {item.category}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${priorityStyle(item.priority)}`}>
                      {item.priority}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{item.content}</p>
                  <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-400">
                    <span>Posted by <strong className="text-slate-600">{item.created_by_name || 'Admin'}</strong></span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(item.created_at).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePin(item.id)}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        item.is_pinned
                          ? 'text-[#0d52b9] bg-blue-50 hover:bg-blue-100'
                          : 'text-slate-400 hover:text-[#0d52b9] hover:bg-slate-100'
                      }`}
                      title={item.is_pinned ? 'Unpin' : 'Pin to top'}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title="Delete announcement"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Publish Announcement</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., Q1 All-Hands Meeting"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="General">General</option>
                    <option value="HR & Culture">HR & Culture</option>
                    <option value="Policy Update">Policy Update</option>
                    <option value="IT & Security">IT & Security</option>
                    <option value="Event">Event</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Message</label>
                <textarea
                  required
                  rows={4}
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  placeholder="Write announcement details..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-slate-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_pinned}
                  onChange={(e) => setForm({ ...form, is_pinned: e.target.checked })}
                  className="rounded border-slate-300 text-[#0d52b9]"
                />
                Pin to top of Announcements
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#0d52b9] text-white rounded-xl font-semibold hover:bg-[#093f93] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Publishing...' : 'Publish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
