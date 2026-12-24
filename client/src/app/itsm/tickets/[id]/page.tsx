'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import { ArrowLeft, Save, Trash2, Sparkles, Send, Clock } from 'lucide-react';
import { apiJson } from '@/lib/api';

export default function ItsmTicketDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params?.id || '');

  const [ticket, setTicket] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [aiResult, setAiResult] = useState<any>(null);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const loadTicket = useCallback(async () => {
    if (!id) return;
    try {
      const [t, m] = await Promise.all([
        apiJson(`/api/tickets/${id}`),
        apiJson('/api/team').catch(() => []),
      ]);
      setTicket(t);
      setMembers(Array.isArray(m) ? m : []);
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Ticket not found', 'error');
    }
  }, [id]);

  useEffect(() => { loadTicket(); }, [loadTicket]);

  const handleSave = async () => {
    if (!ticket) return;
    setSaving(true);
    try {
      await apiJson(`/api/tickets/${ticket.id}`, { method: 'PUT', body: JSON.stringify(ticket) });
      showGlobalToast('Saved', 'Ticket updated', 'success');
      loadTicket();
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClassify = async () => {
    if (!ticket) return;
    const res = await apiJson(`/api/itsm/tickets/${ticket.id}/classify`, { method: 'POST' });
    setAiResult(res);
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim() || !ticket) return;
    try {
      await apiJson(`/api/tickets/${ticket.id}/comments`, { method: 'POST', body: JSON.stringify({ comment: comment.trim() }) });
      setComment('');
      loadTicket();
    } catch (err: any) {
      showGlobalToast('Comment notice', err.message || 'Unable to post comment', 'warning');
    }
  };

  if (!ticket) {
    return (<><Header title="Ticket Workspace" /><div className="p-16 text-center text-sm text-slate-400">Loading ticket...</div></>);
  }

  return (
    <>
      <Header title={ticket.ticket_no} subtitle={ticket.title} />
      <main className="p-4 sm:p-6 lg:p-8 w-full mx-auto space-y-6 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/itsm/tickets" className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50"><ArrowLeft className="w-4 h-4" /></Link>
            <div>
              <span className="font-mono text-[11px] font-bold bg-[#2E1A47] text-white px-2 py-0.5 rounded">{ticket.ticket_no}</span>
              <h1 className="text-xl font-bold text-[#101526] mt-1">{ticket.title}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={async () => { if (!confirm('Delete ticket?')) return; await apiJson(`/api/tickets/${ticket.id}`, { method: 'DELETE' }); router.push('/itsm/tickets'); }} className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[#DC2626] font-bold flex items-center gap-1.5"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
            <button onClick={handleSave} disabled={saving} className="px-5 py-2 rounded-xl bg-[#2E1A47] text-white font-bold flex items-center gap-1.5"><Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Changes'}</button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Status</label><select value={ticket.status || 'Open'} onChange={(e) => setTicket({ ...ticket, status: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"><option>Open</option><option>In Progress</option><option>Pending</option><option>Resolved</option><option>Closed</option></select></div>
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Priority</label><select value={ticket.priority || 'Medium'} onChange={(e) => setTicket({ ...ticket, priority: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"><option>Low</option><option>Medium</option><option>High</option><option>Urgent</option></select></div>
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Assigned To</label><select value={ticket.assigned_to || ''} onChange={(e) => setTicket({ ...ticket, assigned_to: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}</select></div>
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Client</label><input value={ticket.client_name || ''} onChange={(e) => setTicket({ ...ticket, client_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
              </div>
              <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Description</label><textarea rows={4} value={ticket.description || ticket.subtitle || ''} onChange={(e) => setTicket({ ...ticket, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
              <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Resolution Notes</label><textarea rows={3} value={ticket.resolution_notes || ''} onChange={(e) => setTicket({ ...ticket, resolution_notes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-3">
              <h3 className="text-sm font-bold text-[#101526]">Conversation &amp; Replies</h3>
              <form onSubmit={handleComment} className="flex gap-2">
                <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write reply or internal note..." className="flex-1 px-3 py-2 rounded-xl border border-slate-200" />
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#7157DB] text-white font-bold flex items-center gap-1"><Send className="w-3.5 h-3.5" /> Post</button>
              </form>
              <div className="space-y-2 pt-2">
                {(ticket.comments || []).length === 0 ? <p className="text-slate-400">No replies yet.</p> : (ticket.comments || []).map((c: any) => (
                  <div key={c.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="font-bold text-[#101526]">{c.author_name || c.user_name || 'Agent'}</span>
                    <p className="text-slate-700 mt-0.5">{c.comment || c.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#101526] flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-[#7157DB]" /> AI Triage Assistant</h3>
                <button onClick={handleClassify} className="px-3 py-1.5 rounded-lg bg-[#7157DB] text-white font-bold text-[11px]">Analyze</button>
              </div>
              {aiResult ? (
                <div className="space-y-2.5">
                  <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
                    <p>Priority: <strong>{aiResult.suggestedPriority}</strong></p>
                    <p>Category: <strong>{aiResult.suggestedCategory}</strong></p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-600">{aiResult.draftReply}</pre>
                  </div>
                </div>
              ) : (
                <p className="text-slate-400 text-[11px]">Click Analyze to get recommended priority, category, related KB articles, and a draft response.</p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-2">
              <h3 className="text-sm font-bold text-[#101526] flex items-center gap-1.5"><Clock className="w-4 h-4 text-[#2563EB]" /> Audit History</h3>
              {(ticket.history || []).length === 0 ? <p className="text-slate-400">No history entries.</p> : (ticket.history || []).map((h: any) => (
                <div key={h.id} className="text-[11px] p-2 rounded-lg bg-slate-50 border border-slate-100">
                  <strong>{h.actor_name}</strong>: {h.action} — {h.details}
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
