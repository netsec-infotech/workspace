'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  Save,
  Trash2,
  Calendar,
  Paperclip,
  Download,
  Sparkles,
  Mail,
  MessageSquare,
  Send,
  CheckCircle2,
  Clock,
  Upload,
} from 'lucide-react';
import { apiFetch, apiJson, downloadWithAuth } from '@/lib/api';

export default function LeadDetailPage() {
  const params = useParams();
  const router = useRouter();
  const leadId = String(params?.id || '');

  const [lead, setLead] = useState<any>(null);
  const [stages, setStages] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [followups, setFollowups] = useState<any[]>([]);
  const [files, setFiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Follow-up form
  const [fuForm, setFuForm] = useState({ assigned_to_name: '', followup_type: 'Call', due_date: new Date().toISOString().slice(0, 10), due_time: '11:00', notes: '' });
  // Activity form
  const [newActivity, setNewActivity] = useState('');
  // AI Draft
  const [aiDraft, setAiDraft] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadAll = useCallback(async () => {
    if (!leadId) return;
    setLoading(true);
    try {
      const [l, m, t, fu, fl] = await Promise.all([
        apiJson(`/api/crm/leads/${leadId}`),
        apiJson('/api/crm/meta'),
        apiJson('/api/team').catch(() => []),
        apiJson(`/api/crm/leads/${leadId}/followups`).catch(() => []),
        apiJson(`/api/files?module=crm&entity_id=${leadId}`).catch(() => []),
      ]);
      setLead(l);
      setStages(m?.stages || []);
      setMembers(Array.isArray(t) ? t : []);
      setFollowups(Array.isArray(fu) ? fu : []);
      setFiles(Array.isArray(fl) ? fl : []);
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Lead not found', 'error');
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!lead) return;
    setSaving(true);
    try {
      const updated = await apiJson(`/api/crm/leads/${lead.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...lead,
          follow_up_date: lead.follow_up_date ? String(lead.follow_up_date).slice(0, 10) : null,
        }),
      });
      setLead((prev: any) => ({ ...prev, ...updated }));
      showGlobalToast('Saved', 'Lead details updated', 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStageClick = async (stageKey: string) => {
    if (!lead) return;
    await apiJson(`/api/crm/leads/${lead.id}/stage`, { method: 'PATCH', body: JSON.stringify({ stage: stageKey }) });
    loadAll();
    showGlobalToast('Stage Updated', `Moved lead to ${stageKey}`, 'success');
  };

  const handleAddFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !fuForm.due_date) return;
    await apiJson(`/api/crm/leads/${lead.id}/followups`, { method: 'POST', body: JSON.stringify(fuForm) });
    setFuForm({ assigned_to_name: '', followup_type: 'Call', due_date: new Date().toISOString().slice(0, 10), due_time: '11:00', notes: '' });
    loadAll();
    showGlobalToast('Follow-Up Scheduled', 'Team reminder saved', 'success');
  };

  const handleToggleFollowup = async (fu: any) => {
    const next = fu.status === 'Completed' ? 'Pending' : 'Completed';
    await apiJson(`/api/crm/followups/${fu.id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) });
    loadAll();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !lead) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('module', 'crm');
      fd.append('entity_type', 'lead');
      fd.append('entity_id', String(lead.id));
      fd.append('category', 'CRM Supporting Doc');
      const res = await apiFetch('/api/files', { method: 'POST', body: fd });
      if (!res.ok) throw new Error('Upload failed');
      showGlobalToast('Document Uploaded', file.name, 'success');
      loadAll();
    } catch (err: any) {
      showGlobalToast('Upload Error', err.message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteLead = async () => {
    if (!lead || !confirm(`Delete lead ${lead.lead_code}?`)) return;
    await apiJson(`/api/crm/leads/${lead.id}`, { method: 'DELETE' });
    router.push('/crm/leads');
  };

  if (loading) {
    return (<><Header title="Lead Workspace" /><div className="p-16 text-center text-sm text-slate-400">Loading lead workspace...</div></>);
  }
  if (!lead) {
    return (<><Header title="Lead Not Found" /><div className="p-16 text-center text-sm text-slate-500">Lead not found. <Link href="/crm/leads" className="text-[#7157DB] underline">Back to Leads</Link></div></>);
  }

  return (
    <>
      <Header title={lead.company_name} subtitle={`${lead.lead_code} · Full Lead & Follow-Up Workspace`} />
      <main className="p-4 sm:p-6 lg:p-8 w-full mx-auto space-y-6 text-xs">
        {/* Top bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/crm/leads" className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50"><ArrowLeft className="w-4 h-4" /></Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-bold bg-[#2E1A47] text-white px-2 py-0.5 rounded">{lead.lead_code}</span>
                <span className="px-2 py-0.5 rounded-full bg-purple-50 text-[#7157DB] font-bold">Score {lead.lead_score}/100</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#10B981] font-bold">₹{Number(lead.deal_value || 0).toLocaleString('en-IN')}</span>
              </div>
              <h1 className="text-xl font-bold text-[#101526] mt-1">{lead.company_name}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleDeleteLead} className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-[#DC2626] font-bold flex items-center gap-1.5"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
            <button onClick={() => handleSave()} disabled={saving} className="px-5 py-2 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white font-bold flex items-center gap-1.5"><Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Changes'}</button>
          </div>
        </div>

        {/* Stage Progression Bar */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3 flex items-center gap-2 overflow-x-auto">
          {stages.map((st) => {
            const active = String(lead.stage).toUpperCase() === st.stage_key.toUpperCase();
            return (
              <button
                key={st.stage_key}
                onClick={() => handleStageClick(st.stage_key)}
                className={`px-3.5 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all ${active ? 'text-white shadow-sm' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
                style={active ? { backgroundColor: st.color } : undefined}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        {/* Main 2-column Full Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* LEFT 2 COLS: Lead Details + Team Follow-ups + Supporting Documents */}
          <div className="lg:col-span-2 space-y-6">
            {/* Editable Details */}
            <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <h3 className="text-sm font-bold text-[#101526]">Lead &amp; Account Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Company</label><input value={lead.company_name || ''} onChange={(e) => setLead({ ...lead, company_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Contact Person</label><input value={lead.contact_person || ''} onChange={(e) => setLead({ ...lead, contact_person: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Email</label><input value={lead.business_email || ''} onChange={(e) => setLead({ ...lead, business_email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Phone</label><input value={lead.business_phone || ''} onChange={(e) => setLead({ ...lead, business_phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Website</label><input value={lead.website || ''} onChange={(e) => setLead({ ...lead, website: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Deal Value (INR)</label><input type="number" value={lead.deal_value || 0} onChange={(e) => setLead({ ...lead, deal_value: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">City</label><input value={lead.city || ''} onChange={(e) => setLead({ ...lead, city: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Industry</label><input value={lead.industry || ''} onChange={(e) => setLead({ ...lead, industry: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
                <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Lead Score (0-100)</label><input type="number" min="0" max="100" value={lead.lead_score || 0} onChange={(e) => setLead({ ...lead, lead_score: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
              </div>
              <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Service Requirements</label><textarea rows={2} value={lead.service_requirements || ''} onChange={(e) => setLead({ ...lead, service_requirements: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
              <div><label className="text-[11px] font-semibold text-slate-500 block mb-1">Notes</label><textarea rows={2} value={lead.notes || ''} onChange={(e) => setLead({ ...lead, notes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" /></div>
            </form>

            {/* TEAM FOLLOW-UPS SCHEDULER */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <h3 className="text-sm font-bold text-[#101526] flex items-center gap-2"><Calendar className="w-4 h-4 text-[#7157DB]" /> Team Follow-Ups ({followups.length})</h3>
              <form onSubmit={handleAddFollowup} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                <select value={fuForm.followup_type} onChange={(e) => setFuForm({ ...fuForm, followup_type: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white">
                  <option>Call</option><option>Email</option><option>WhatsApp</option><option>Meeting</option><option>Proposal Review</option>
                </select>
                <select value={fuForm.assigned_to_name} onChange={(e) => setFuForm({ ...fuForm, assigned_to_name: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white">
                  <option value="">Assign to me</option>
                  {members.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}
                </select>
                <input type="date" required value={fuForm.due_date} onChange={(e) => setFuForm({ ...fuForm, due_date: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white" />
                <input value={fuForm.notes} onChange={(e) => setFuForm({ ...fuForm, notes: e.target.value })} placeholder="Agenda / notes..." className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white" />
                <button type="submit" className="px-3 py-2 rounded-lg bg-[#7157DB] text-white font-bold">Schedule</button>
              </form>
              <div className="space-y-2">
                {followups.length === 0 ? <p className="text-slate-400 py-4 text-center">No follow-ups scheduled yet.</p> : followups.map((fu) => (
                  <div key={fu.id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50/70">
                    <div className="flex items-center gap-3 min-w-0">
                      <button onClick={() => handleToggleFollowup(fu)} className="shrink-0">
                        {fu.status === 'Completed' ? <CheckCircle2 className="w-5 h-5 text-[#10B981]" /> : <Clock className="w-5 h-5 text-[#F97316]" />}
                      </button>
                      <div className="min-w-0">
                        <div className={`font-bold ${fu.status === 'Completed' ? 'line-through text-slate-400' : 'text-[#101526]'}`}>
                          {fu.followup_type} · {fu.assigned_to_name}
                        </div>
                        <div className="text-[11px] text-slate-500">{String(fu.due_date).slice(0, 10)} at {fu.due_time} {fu.notes ? `— ${fu.notes}` : ''}</div>
                      </div>
                    </div>
                    <button onClick={async () => { await apiJson(`/api/crm/followups/${fu.id}`, { method: 'DELETE' }); loadAll(); }} className="text-slate-400 hover:text-[#DC2626]"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            </div>

            {/* SUPPORTING DOCUMENTS */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#101526] flex items-center gap-2"><Paperclip className="w-4 h-4 text-[#2563EB]" /> Supporting Documents ({files.length})</h3>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold">
                  <Upload className="w-3.5 h-3.5" /> {uploading ? 'Uploading...' : 'Upload Document'}
                  <input type="file" onChange={handleFileUpload} className="hidden" disabled={uploading} />
                </label>
              </div>
              {files.length === 0 ? (
                <div className="p-8 border border-dashed border-slate-200 rounded-xl text-center text-slate-400">Upload proposals, NDAs, network diagrams, or discovery sheets.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {files.map((f) => (
                    <div key={f.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#101526] truncate">{f.name}</p>
                        <p className="text-[10px] text-slate-400">{f.size} · Uploaded by {f.uploadedBy} on {f.uploadedAt}</p>
                      </div>
                      <button onClick={() => downloadWithAuth(`/api/files/${f.id}/download`, f.name)} className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold flex items-center gap-1 shrink-0">
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COL: AI Draft + Activity Timeline */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#101526] flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-[#7157DB]" /> AI Outreach Draft</h3>
                <button
                  onClick={async () => {
                    setAiLoading(true);
                    try { setAiDraft(await apiJson(`/api/crm/leads/${lead.id}/ai-draft`, { method: 'POST' })); }
                    finally { setAiLoading(false); }
                  }}
                  disabled={aiLoading}
                  className="px-3 py-1.5 rounded-lg bg-[#7157DB] text-white font-bold text-[11px]"
                >
                  {aiLoading ? 'Drafting...' : 'Generate'}
                </button>
              </div>
              {aiDraft ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="font-bold flex items-center gap-1 text-slate-800 mb-1"><Mail className="w-3.5 h-3.5" /> {aiDraft.email.subject}</div>
                    <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-600">{aiDraft.email.body}</pre>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="font-bold flex items-center gap-1 text-emerald-800 mb-1"><MessageSquare className="w-3.5 h-3.5" /> WhatsApp Draft</div>
                    <p className="text-[11px] text-emerald-900">{aiDraft.whatsapp.message}</p>
                  </div>
                </div>
              ) : (
                <p className="text-slate-400 text-[11px]">Generate a personalized email &amp; WhatsApp draft tailored to this lead&apos;s industry and requirements (human approval required).</p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#101526]">Activity Timeline</h3>
              <form onSubmit={async (e) => { e.preventDefault(); if (!newActivity.trim()) return; await apiJson(`/api/crm/leads/${lead.id}/activities`, { method: 'POST', body: JSON.stringify({ activity_type: 'note', summary: newActivity.trim() }) }); setNewActivity(''); loadAll(); }} className="flex gap-2">
                <input value={newActivity} onChange={(e) => setNewActivity(e.target.value)} placeholder="Log call, note or update..." className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200" />
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#2E1A47] text-white font-bold"><Send className="w-3.5 h-3.5" /></button>
              </form>
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {(lead.activities || []).map((a: any) => (
                  <div key={a.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-slate-700"><strong>{a.actor_name}</strong> {a.summary}</p>
                    <span className="text-[10px] text-slate-400">{new Date(a.created_at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
