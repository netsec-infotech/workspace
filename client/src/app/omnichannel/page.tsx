'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import {
  Search,
  MessageSquare,
  Mail,
  Globe,
  Send,
  Sparkles,
  UserPlus,
  CheckCheck,
  StickyNote,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { apiJson } from '@/lib/api';

const CHANNEL_BADGE: Record<string, { label: string; color: string }> = {
  whatsapp: { label: 'WhatsApp', color: 'bg-emerald-50 text-[#10B981]' },
  instagram: { label: 'Instagram', color: 'bg-pink-50 text-pink-600' },
  facebook: { label: 'Messenger', color: 'bg-blue-50 text-[#2563EB]' },
  gmail: { label: 'Gmail', color: 'bg-rose-50 text-[#DC2626]' },
  outlook: { label: 'Outlook', color: 'bg-indigo-50 text-indigo-600' },
  webchat: { label: 'Live Chat', color: 'bg-purple-50 text-[#7157DB]' },
};

export default function OmnichannelInboxPage() {
  const [conversations, setConversations] = useState<any[]>([]);
  const [activeConv, setActiveConv] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [channelFilter, setChannelFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [msgText, setMsgText] = useState('');
  const [isNote, setIsNote] = useState(false);
  const [aiSuggest, setAiSuggest] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadConversations = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (channelFilter !== 'all') q.set('channel', channelFilter);
      if (search.trim()) q.set('search', search.trim());
      const [list, tpls] = await Promise.all([
        apiJson(`/api/omnichannel/conversations?${q.toString()}`),
        apiJson('/api/omnichannel/templates').catch(() => []),
      ]);
      const arr = Array.isArray(list) ? list : [];
      setConversations(arr);
      setTemplates(Array.isArray(tpls) ? tpls : []);
      if (!activeConv && arr.length > 0) openConversation(arr[0].id);
    } catch (err: any) {
      showGlobalToast('Inbox Error', err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [channelFilter, search]);

  const openConversation = async (id: number) => {
    setAiSuggest(null);
    try {
      const data = await apiJson(`/api/omnichannel/conversations/${id}`);
      setActiveConv(data);
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    }
  };

  useEffect(() => { loadConversations(); }, [loadConversations]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !msgText.trim()) return;
    try {
      await apiJson(`/api/omnichannel/conversations/${activeConv.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: msgText.trim(), direction: isNote ? 'note' : 'outbound' }),
      });
      setMsgText('');
      openConversation(activeConv.id);
      loadConversations();
    } catch (err: any) {
      showGlobalToast('Send Error', err.message, 'error');
    }
  };

  const handleConvertLead = async () => {
    if (!activeConv) return;
    try {
      const res = await apiJson(`/api/omnichannel/conversations/${activeConv.id}/convert-to-lead`, { method: 'POST' });
      showGlobalToast('CRM Lead Linked', res.alreadyLinked ? 'Already linked to a CRM lead' : 'New CRM lead created!', 'success');
      openConversation(activeConv.id);
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    }
  };

  const handleAiSuggest = async () => {
    if (!activeConv) return;
    const res = await apiJson(`/api/omnichannel/conversations/${activeConv.id}/ai-suggest`, { method: 'POST' });
    setAiSuggest(res);
  };

  return (
    <>
      <Header title="Omnichannel Unified Inbox" subtitle="WhatsApp, Instagram, Messenger, Email & Live Chat in one workspace" />
      <main className="p-4 sm:p-5 w-full mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-140px)] min-h-[620px]">
          {/* LEFT: Conversation List */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-[#E7EAF1] flex flex-col overflow-hidden shadow-2xs text-xs">
            <div className="p-3 border-b border-slate-100 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search conversations..." className="w-full pl-8 pr-2 py-1.5 rounded-xl bg-[#F5F7FB] border border-[#E7EAF1] focus:outline-none focus:border-[#7157DB]" />
                </div>
                <button onClick={loadConversations} className="p-1.5 rounded-xl border border-[#E7EAF1] hover:bg-slate-50"><RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /></button>
              </div>
              <div className="flex flex-wrap gap-1">
                {['all', 'webchat', 'whatsapp', 'instagram', 'facebook', 'gmail'].map((ch) => (
                  <button key={ch} onClick={() => setChannelFilter(ch)} className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${channelFilter === ch ? 'bg-[#292052] text-white' : 'bg-slate-100 text-slate-600'}`}>
                    {ch}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {conversations.length === 0 ? (
                <p className="text-center text-slate-400 py-10">No conversations found.</p>
              ) : conversations.map((c) => {
                const badge = CHANNEL_BADGE[c.channel_type] || { label: c.channel_type, color: 'bg-slate-100 text-slate-600' };
                const active = activeConv?.id === c.id;
                return (
                  <button key={c.id} onClick={() => openConversation(c.id)} className={`w-full text-left p-3 rounded-xl border transition-all ${active ? 'bg-purple-50/70 border-[#7157DB]/40' : 'border-transparent hover:bg-slate-50'}`}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-[#172033] truncate">{c.customer_name}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${badge.color}`}>{badge.label}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-1">{c.last_message || 'No messages'}</p>
                    <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-400">
                      <span>{c.customer_company || c.assigned_to_name}</span>
                      {c.unread_count > 0 && <span className="px-1.5 rounded-full bg-[#2563EB] text-white font-bold">{c.unread_count}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CENTER: Conversation View */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E7EAF1] flex flex-col overflow-hidden shadow-2xs text-xs">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-[#F5F7FB]/50">
              <div>
                <h3 className="text-sm font-bold text-[#172033]">{activeConv?.customer_name || 'Select a Conversation'}</h3>
                <p className="text-[10px] text-slate-500">{activeConv ? `${activeConv.channel_type.toUpperCase()} · ${activeConv.status}` : 'Unified Omnichannel Stream'}</p>
              </div>
              {activeConv && (
                <button onClick={handleAiSuggest} className="px-3 py-1.5 rounded-xl bg-purple-50 text-[#7157DB] hover:bg-purple-100 font-bold text-[11px] flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> AI Suggest Reply
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F5F7FB]/40">
              {!activeConv ? (
                <div className="h-full flex items-center justify-center text-slate-400">Choose a conversation from the left panel.</div>
              ) : (activeConv.messages || []).map((m: any) => {
                const isOut = m.direction === 'outbound';
                const isInternal = m.direction === 'note';
                return (
                  <div key={m.id} className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[78%] rounded-2xl px-4 py-2.5 shadow-2xs ${isInternal ? 'bg-amber-50 border border-amber-200 text-amber-900' : isOut ? 'bg-[#2563EB] text-white rounded-br-sm' : 'bg-white border border-slate-100 text-slate-800 rounded-bl-sm'}`}>
                      <div className="text-[10px] font-bold opacity-75 mb-0.5">{m.sender_name}{isInternal ? ' · Internal Note' : ''}</div>
                      <p className="leading-relaxed whitespace-pre-wrap">{m.body}</p>
                      <div className="text-[9px] opacity-70 mt-1 flex items-center gap-1">
                        {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {isOut && <><CheckCheck className="w-3 h-3" /> {m.delivery_status.replace(/_/g, ' ')}</>}
                      </div>
                    </div>
                  </div>
                );
              })}

              {aiSuggest && (
                <div className="p-3.5 rounded-xl bg-white border border-[#7157DB]/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#7157DB] flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> AI Suggestion (Human Approval Required)</span>
                    <button onClick={() => setMsgText(aiSuggest.suggestedReply)} className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#7157DB] text-white">Use Draft</button>
                  </div>
                  <p className="text-[11px] text-slate-600">{aiSuggest.intent} · {aiSuggest.sentiment}</p>
                  <p className="text-[11px] bg-slate-50 p-2 rounded-lg text-slate-700">{aiSuggest.suggestedReply}</p>
                </div>
              )}
            </div>

            <form onSubmit={handleSend} className="p-3 border-t border-slate-100 bg-white space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => setIsNote(false)} className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${!isNote ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-600'}`}>Reply</button>
                  <button type="button" onClick={() => setIsNote(true)} className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 ${isNote ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600'}`}><StickyNote className="w-3 h-3" /> Internal Note</button>
                </div>
                {templates.length > 0 && (
                  <select defaultValue="" onChange={(e) => { if (e.target.value) { setMsgText(e.target.value); e.target.value = ''; } }} className="px-2 py-1 rounded-lg border border-slate-200 text-[10px] bg-slate-50">
                    <option value="">Insert Template...</option>
                    {templates.map((t) => <option key={t.id} value={t.body}>{t.name}</option>)}
                  </select>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input value={msgText} onChange={(e) => setMsgText(e.target.value)} placeholder={isNote ? 'Write internal team note...' : 'Type your reply...'} className="flex-1 px-3.5 py-2 rounded-xl bg-[#F5F7FB] border border-[#E7EAF1] focus:bg-white focus:outline-none focus:border-[#7157DB]" />
                <button type="submit" disabled={!activeConv || !msgText.trim()} className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold flex items-center gap-1 disabled:opacity-40"><Send className="w-3.5 h-3.5" /> Send</button>
              </div>
            </form>
          </div>

          {/* RIGHT: Customer Context */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-[#E7EAF1] p-4 space-y-4 overflow-y-auto shadow-2xs text-xs">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Customer Context</h4>
            {activeConv ? (
              <>
                <div className="p-3.5 rounded-xl bg-[#F5F7FB] space-y-1">
                  <p className="text-sm font-bold text-[#172033]">{activeConv.customer_name}</p>
                  <p className="text-[11px] text-slate-500">{activeConv.customer_company || 'Direct Contact'}</p>
                  {activeConv.customer_email && <p className="text-[11px] text-[#2563EB] flex items-center gap-1"><Mail className="w-3 h-3" /> {activeConv.customer_email}</p>}
                  {activeConv.customer_phone && <p className="text-[11px] text-slate-600">{activeConv.customer_phone}</p>}
                </div>

                {activeConv.linked_lead_id ? (
                  <Link href={`/crm/leads/${activeConv.linked_lead_id}`} className="block p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors space-y-1">
                    <div className="flex items-center justify-between font-bold text-[#10B981]">
                      <span>Linked CRM Lead</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                    <p className="font-mono text-[10px] text-slate-600">{activeConv.lead_code} · {activeConv.lead_stage}</p>
                    <p className="font-bold text-[#172033]">Score: {activeConv.lead_score ?? '—'} · ₹{Number(activeConv.deal_value || 0).toLocaleString('en-IN')}</p>
                  </Link>
                ) : (
                  <button onClick={handleConvertLead} className="w-full py-2.5 rounded-xl bg-[#292052] hover:bg-[#3a2d73] text-white font-bold flex items-center justify-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 text-[#36C8AE]" /> Convert to CRM Lead
                  </button>
                )}

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Omnichannel Navigation</span>
                  <Link href="/omnichannel/channels" className="block p-2 rounded-lg bg-slate-50 hover:bg-slate-100 font-semibold text-slate-700 flex items-center gap-2"><Globe className="w-3.5 h-3.5 text-[#7157DB]" /> Channel Connections</Link>
                  <Link href="/omnichannel/templates" className="block p-2 rounded-lg bg-slate-50 hover:bg-slate-100 font-semibold text-slate-700 flex items-center gap-2"><MessageSquare className="w-3.5 h-3.5 text-[#10B981]" /> Message Templates</Link>
                </div>
              </>
            ) : (
              <p className="text-slate-400">Select a conversation to view CRM context.</p>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
