'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Header from '@/components/Header';
import {
  Sparkles,
  Send,
  ArrowRight,
  Plus,
  MessageSquare,
  TrendingUp,
  Clock,
  Target,
  Zap,
  Calendar,
  FileText,
  Bookmark,
} from 'lucide-react';
import { apiJson } from '@/lib/api';

const SAVED_PROMPTS = [
  { label: 'Hot & High-Potential Leads', prompt: 'Show all high-potential leads', icon: Target },
  { label: 'Overdue Follow-Ups', prompt: 'Show my overdue follow-ups', icon: Clock },
  { label: 'Won Deals & Revenue', prompt: 'Won deals and revenue summary', icon: TrendingUp },
  { label: 'Live Pipeline Snapshot', prompt: 'Live pipeline snapshot', icon: Zap },
];

const AGENTS = [
  { id: 'sales', name: 'Sales Copilot', desc: 'Pipeline, deals & follow-ups' },
  { id: 'hunter', name: 'Lead Hunter AI', desc: 'ICP & prospect insights' },
  { id: 'analyst', name: 'Revenue Analyst', desc: 'Forecasts & conversion' },
];

export default function CrmAssistantPage() {
  const [prompt, setPrompt] = useState('');
  const [agent, setAgent] = useState('sales');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<Array<{ q: string; res: any; at: string }>>([]);
  const [crmStats, setCrmStats] = useState<any>(null);

  useEffect(() => {
    apiJson('/api/crm/r2/dashboard').then((d) => setCrmStats(d?.kpis || null)).catch(() => {});
  }, []);

  const ask = async (text: string) => {
    const q = text.trim();
    if (!q) return;
    setLoading(true);
    setPrompt('');
    try {
      const res = await apiJson('/api/crm/r2/assistant', { method: 'POST', body: JSON.stringify({ prompt: q }) });
      setHistory((prev) => [{ q, res, at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }, ...prev]);
    } catch (err: any) {
      setHistory((prev) => [{ q, res: { title: 'Request Error', summary: err.message || 'Unable to query AI assistant.', records: [] }, at: 'Now' }, ...prev]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Header title="AI Sales Assistant" subtitle="NEXUS Light Intelligence Workspace" />
      <main className="p-4 sm:p-5 w-full mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-140px)] min-h-[620px]">
          {/* LEFT PANEL: Agent Selector & Saved Prompts */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-[#E7EAF1] p-4 flex flex-col gap-4 overflow-y-auto shadow-2xs text-xs">
            <button
              onClick={() => setHistory([])}
              className="w-full py-2.5 px-3 rounded-xl bg-[#292052] hover:bg-[#3a2d73] text-white font-bold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4 text-[#36C8AE]" /> New Conversation
            </button>

            <div className="space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">AI Agent Mode</span>
              <div className="space-y-1.5">
                {AGENTS.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setAgent(a.id)}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all ${agent === a.id ? 'bg-purple-50 border-[#7157DB]/40 text-[#292052]' : 'bg-slate-50/70 border-slate-100 text-slate-600 hover:bg-slate-100'}`}
                  >
                    <div className="font-bold flex items-center gap-1.5"><Sparkles className="w-3 h-3 text-[#7157DB]" /> {a.name}</div>
                    <p className="text-[10px] text-slate-500 mt-0.5">{a.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1"><Bookmark className="w-3 h-3" /> Saved Prompts</span>
              <div className="space-y-1.5">
                {SAVED_PROMPTS.map((sp) => {
                  const Icon = sp.icon;
                  return (
                    <button
                      key={sp.label}
                      onClick={() => ask(sp.prompt)}
                      className="w-full text-left px-3 py-2 rounded-xl border border-slate-100 hover:border-[#7157DB]/30 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium"
                    >
                      <Icon className="w-3.5 h-3.5 text-[#7157DB] shrink-0" />
                      <span className="truncate">{sp.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {history.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Recent Queries</span>
                {history.slice(0, 6).map((h, i) => (
                  <div key={i} className="px-2.5 py-1.5 rounded-lg bg-slate-50 text-[11px] text-slate-600 truncate flex items-center gap-1.5">
                    <MessageSquare className="w-3 h-3 text-slate-400 shrink-0" /> {h.q}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* CENTER PANEL: Light Conversational AI Workspace */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E7EAF1] flex flex-col overflow-hidden shadow-2xs">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-[#F5F7FB]/60">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#7157DB] text-white flex items-center justify-center"><Sparkles className="w-4 h-4" /></div>
                <div>
                  <h2 className="text-sm font-bold text-[#172033]">NetSec AI Sales Assistant</h2>
                  <p className="text-[10px] text-slate-500">Live PostgreSQL CRM Intelligence · Authorized Tenant Scope</p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#10B981] text-[10px] font-bold">Live DB</span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F5F7FB]/40">
              {history.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center space-y-5 px-4">
                  <div className="w-12 h-12 rounded-2xl bg-purple-100 text-[#7157DB] flex items-center justify-center">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#172033]">What can I help you analyze today?</h3>
                    <p className="text-xs text-slate-500 mt-1 max-w-md">Ask questions about your live leads, overdue follow-ups, pipeline forecasts, or won revenue.</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-lg text-left">
                    {SAVED_PROMPTS.map((sp) => {
                      const Icon = sp.icon;
                      return (
                        <button
                          key={sp.label}
                          onClick={() => ask(sp.prompt)}
                          className="p-3.5 rounded-xl bg-white border border-[#E7EAF1] hover:border-[#7157DB]/40 hover:shadow-xs transition-all space-y-1"
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#172033]">
                            <Icon className="w-3.5 h-3.5 text-[#7157DB]" /> {sp.label}
                          </div>
                          <p className="text-[11px] text-slate-400">{sp.prompt}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                history.map((item, idx) => (
                  <div key={idx} className="space-y-2.5">
                    <div className="flex justify-end">
                      <div className="bg-[#2563EB] text-white px-4 py-2 rounded-2xl rounded-br-sm text-xs max-w-[80%] shadow-2xs">
                        {item.q}
                      </div>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#E7EAF1] p-4 space-y-3 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-[#172033]">{item.res.title}</h4>
                        <span className="text-[10px] text-slate-400">{item.at}</span>
                      </div>
                      <p className="text-xs text-slate-600">{item.res.summary}</p>
                      {Array.isArray(item.res.records) && item.res.records.length > 0 && (
                        <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                          {item.res.records.map((r: any) => (
                            <Link key={r.id} href={`/crm/leads/${r.id}`} className="p-2.5 flex items-center justify-between hover:bg-slate-50 text-xs">
                              <div>
                                <span className="font-mono text-[10px] text-slate-400 mr-2">{r.lead_code}</span>
                                <span className="font-bold text-[#172033]">{r.company_name}</span>
                                <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{r.stage}</span>
                              </div>
                              <span className="font-bold text-[#7157DB] inline-flex items-center gap-1">
                                ₹{Number(r.deal_value || 0).toLocaleString('en-IN')} <ArrowRight className="w-3 h-3" />
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); ask(prompt); }} className="p-3 border-t border-slate-100 bg-white flex items-center gap-2">
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask about overdue follow-ups, hot leads, won deals..."
                className="flex-1 px-4 py-2.5 text-xs rounded-xl bg-[#F5F7FB] border border-[#E7EAF1] focus:bg-white focus:outline-none focus:border-[#7157DB]"
              />
              <button type="submit" disabled={loading || !prompt.trim()} className="px-4 py-2.5 rounded-xl bg-[#7157DB] hover:bg-[#5e46c4] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50">
                <Send className="w-3.5 h-3.5" /> {loading ? 'Thinking...' : 'Ask AI'}
              </button>
            </form>
          </div>

          {/* RIGHT CONTEXT PANEL: Live CRM Snapshot */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-[#E7EAF1] p-4 flex flex-col gap-4 overflow-y-auto shadow-2xs text-xs">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Live CRM Context</h4>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[#F5F7FB] border border-slate-100">
                <span className="text-[10px] font-semibold text-slate-400">Total Leads</span>
                <p className="text-lg font-extrabold text-[#172033]">{crmStats?.total_leads ?? '—'}</p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                <span className="text-[10px] font-semibold text-emerald-700">Won Deals</span>
                <p className="text-lg font-extrabold text-[#10B981]">{crmStats?.won_deals ?? '—'}</p>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-100">
                <span className="text-[10px] font-semibold text-rose-700">Overdue</span>
                <p className="text-lg font-extrabold text-[#DC2626]">{crmStats?.followups_overdue ?? '—'}</p>
              </div>
              <div className="p-3 rounded-xl bg-purple-50 border border-purple-100">
                <span className="text-[10px] font-semibold text-[#7157DB]">Conversion</span>
                <p className="text-lg font-extrabold text-[#292052]">{crmStats?.conversion_rate ?? 0}%</p>
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Quick Shortcuts</span>
              {[
                { label: 'Unified Omnichannel Inbox', href: '/omnichannel', icon: MessageSquare },
                { label: 'Lead Pipeline Kanban', href: '/crm/pipeline', icon: TrendingUp },
                { label: 'AI Lead Scraper', href: '/crm/scraper', icon: Sparkles },
                { label: 'CRM Meetings', href: '/crm/meetings', icon: Calendar },
                { label: 'Quotations & Proposals', href: '/crm/quotations', icon: FileText },
              ].map((l) => {
                const Icon = l.icon;
                return (
                  <Link key={l.href} href={l.href} className="p-2.5 rounded-xl bg-slate-50 hover:bg-purple-50 hover:text-[#7157DB] flex items-center justify-between font-semibold text-slate-700 transition-colors">
                    <span className="flex items-center gap-2"><Icon className="w-3.5 h-3.5" /> {l.label}</span>
                    <ArrowRight className="w-3 h-3 opacity-50" />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
