'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import NexusKpiCard from '@/components/NexusKpiCard';
import { Calendar, Video, Plus, Trash2, CheckCircle2, Clock } from 'lucide-react';
import { apiJson } from '@/lib/api';

export default function CrmMeetingsPage() {
  const [meetings, setMeetings] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [form, setForm] = useState({ title: '', lead_id: '', company_name: '', meeting_type: 'Video Call', scheduled_at: '', location_or_link: '', notes: '' });

  const loadAll = useCallback(async () => {
    const [m, l] = await Promise.all([
      apiJson('/api/crm/r2/meetings').catch(() => []),
      apiJson('/api/crm/leads').catch(() => []),
    ]);
    setMeetings(Array.isArray(m) ? m : []);
    setLeads(Array.isArray(l) ? l : []);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const lead = leads.find((x) => String(x.id) === form.lead_id);
    await apiJson('/api/crm/r2/meetings', {
      method: 'POST',
      body: JSON.stringify({ ...form, lead_id: lead?.id || null, company_name: lead?.company_name || form.company_name }),
    });
    setForm({ title: '', lead_id: '', company_name: '', meeting_type: 'Video Call', scheduled_at: '', location_or_link: '', notes: '' });
    showGlobalToast('Meeting Scheduled', 'Saved to CRM calendar', 'success');
    loadAll();
  };

  const completed = meetings.filter((m) => m.status === 'Completed').length;
  const scheduled = meetings.filter((m) => m.status === 'Scheduled').length;

  return (
    <>
      <Header title="CRM Meetings" subtitle="Schedule discovery calls, demos & executive reviews" />
      <main className="p-4 sm:p-6 lg:p-7 space-y-5 w-full mx-auto text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <NexusKpiCard label="Total Meetings" value={meetings.length} subtitle="All appointments" icon={Calendar} variant="plum" badgeLabel="Table" />
          <NexusKpiCard label="Scheduled" value={scheduled} subtitle="Upcoming calls" icon={Clock} variant="blue" badgeLabel="Table" />
          <NexusKpiCard label="Completed" value={completed} subtitle="Closed sessions" icon={CheckCircle2} variant="emerald" badgeLabel="Table" />
        </div>

        <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-200/80 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Meeting title *" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <select value={form.lead_id} onChange={(e) => setForm({ ...form, lead_id: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
            <option value="">Link to Lead (optional)</option>
            {leads.map((l) => <option key={l.id} value={l.id}>{l.company_name}</option>)}
          </select>
          <input required type="datetime-local" value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#2E1A47] text-white font-bold flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" /> Schedule Meeting</button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
              <tr><th className="py-3 px-4">Meeting</th><th className="py-3 px-3">Company</th><th className="py-3 px-3">Type</th><th className="py-3 px-3">Scheduled</th><th className="py-3 px-3">Status</th><th className="py-3 px-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {meetings.length === 0 ? <tr><td colSpan={6} className="py-10 text-center text-slate-400">No meetings scheduled yet.</td></tr> : meetings.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-[#101526]">{m.title}</td>
                  <td className="py-3 px-3 text-slate-600">{m.company_name || '—'}</td>
                  <td className="py-3 px-3 inline-flex items-center gap-1 text-slate-600"><Video className="w-3.5 h-3.5 text-[#7157DB]" />{m.meeting_type}</td>
                  <td className="py-3 px-3 text-slate-600">{new Date(m.scheduled_at).toLocaleString()}</td>
                  <td className="py-3 px-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${m.status === 'Completed' ? 'bg-emerald-50 text-[#10B981]' : 'bg-blue-50 text-[#2563EB]'}`}>{m.status}</span></td>
                  <td className="py-3 px-3 text-right space-x-2">
                    {m.status !== 'Completed' && <button onClick={async () => { await apiJson(`/api/crm/r2/meetings/${m.id}`, { method: 'PUT', body: JSON.stringify({ status: 'Completed' }) }); loadAll(); }} className="text-[#10B981] font-bold">Complete</button>}
                    <button onClick={async () => { await apiJson(`/api/crm/r2/meetings/${m.id}`, { method: 'DELETE' }); loadAll(); }} className="text-slate-400 hover:text-[#DC2626]"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </>
  );
}
