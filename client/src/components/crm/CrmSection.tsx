'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import NexusKpiCard from '@/components/NexusKpiCard';
import {
  Database,
  Sparkles,
  Plus,
  Search,
  Download,
  RefreshCw,
  IndianRupee,
  Target,
  Trophy,
  Clock,
  X,
  Trash2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { apiJson, downloadWithAuth } from '@/lib/api';

export type CrmSectionMode = 'dashboard' | 'pipeline' | 'leads' | 'companies' | 'contacts' | 'ai-leads' | 'reports';

const PAGE_TITLES: Record<CrmSectionMode, { title: string; subtitle: string }> = {
  dashboard: { title: 'CRM Dashboard', subtitle: 'Sales KPIs, pipeline conversion & outreach overview' },
  pipeline: { title: 'Lead Pipeline', subtitle: 'Drag-and-drop opportunities across configurable sales stages' },
  leads: { title: 'Lead Database', subtitle: 'Search, score, bulk delete, import and manage all business leads' },
  companies: { title: 'Companies', subtitle: 'Enterprise accounts and target organization table' },
  contacts: { title: 'Contacts', subtitle: 'Decision-makers and consent-tracked contact directory' },
  'ai-leads': { title: 'AI Lead Engine', subtitle: 'Industry discovery templates, ICP targeting & suppression list' },
  reports: { title: 'Sales Reports', subtitle: 'Pipeline funnel, source attribution & revenue analytics' },
};

function formatINR(val: number | string) {
  const num = Number(val || 0);
  if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  return `₹${num.toLocaleString('en-IN')}`;
}

export default function CrmSection({ mode }: { mode: CrmSectionMode }) {
  const router = useRouter();
  const [meta, setMeta] = useState<any>(null);
  const [leads, setLeads] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [reports, setReports] = useState<any>(null);
  const [suppression, setSuppression] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('All');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);

  const [showAddCompany, setShowAddCompany] = useState(false);
  const [newCompany, setNewCompany] = useState({ name: '', industry: '', company_size: '50-250', city: '', email: '', phone: '' });
  const [showImport, setShowImport] = useState(false);
  const [importCsv, setImportCsv] = useState('company_name,contact_person,business_email,city,industry,deal_value\n');
  const [suppressInput, setSuppressInput] = useState('');
  const [newCampaign, setNewCampaign] = useState({ name: '', industry: 'Cybersecurity', target_city: 'Mumbai', keywords: '', icp_size: '50-500' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    setSelectedIds([]);
    try {
      const q = new URLSearchParams();
      if (stageFilter !== 'All') q.set('stage', stageFilter);
      if (search.trim()) q.set('search', search.trim());

      const [m, l] = await Promise.all([
        apiJson('/api/crm/meta'),
        apiJson(`/api/crm/leads?${q.toString()}`),
      ]);
      setMeta(m);
      setLeads(Array.isArray(l) ? l : []);

      if (mode === 'companies') apiJson('/api/crm/companies').then(setCompanies).catch(() => {});
      if (mode === 'contacts') apiJson('/api/crm/contacts').then(setContacts).catch(() => {});
      if (mode === 'reports' || mode === 'dashboard') apiJson('/api/crm/reports').then(setReports).catch(() => {});
      if (mode === 'ai-leads') apiJson('/api/crm/suppression').then(setSuppression).catch(() => {});
    } catch (err: any) {
      setApiError(err.message || 'Unable to reach CRM API. Ensure backend is running and you are logged in.');
    } finally {
      setLoading(false);
    }
  }, [mode, stageFilter, search]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkDelete = async (endpoint: string, label: string) => {
    if (!selectedIds.length) return;
    if (!confirm(`Delete ${selectedIds.length} selected ${label}? This cannot be undone.`)) return;
    try {
      const res = await apiJson(endpoint, { method: 'POST', body: JSON.stringify({ ids: selectedIds }) });
      showGlobalToast('Deleted', `Removed ${res.deleted || selectedIds.length} ${label}`, 'success');
      loadAll();
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    }
  };

  const handleMoveStage = async (leadId: number, stage: string) => {
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, stage } : l)));
    try {
      await apiJson(`/api/crm/leads/${leadId}/stage`, { method: 'PATCH', body: JSON.stringify({ stage, position: 0 }) });
      loadAll();
      showGlobalToast('Stage Updated', `Moved lead to ${stage}`, 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
      loadAll();
    }
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiJson('/api/crm/companies', { method: 'POST', body: JSON.stringify(newCompany) });
      setShowAddCompany(false);
      setNewCompany({ name: '', industry: '', company_size: '50-250', city: '', email: '', phone: '' });
      loadAll();
      showGlobalToast('Company Added', 'Saved to CRM directory', 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    }
  };

  const handleBulkImport = async () => {
    const lines = importCsv.trim().split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return showGlobalToast('Import', 'Add at least one row below the header', 'warning');
    const headers = lines[0].split(',').map((h) => h.trim());
    const parsed = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim());
      const obj: any = {};
      headers.forEach((h, i) => { obj[h] = cols[i] || ''; });
      return obj;
    });
    const res = await apiJson('/api/crm/leads/bulk-import', { method: 'POST', body: JSON.stringify({ leads: parsed }) });
    setShowImport(false);
    loadAll();
    showGlobalToast('Import Complete', `Imported ${res.imported}, skipped ${res.skippedDuplicate} duplicate(s), ${res.skippedSuppressed} suppressed`, 'success');
  };

  const stages: any[] = meta?.stages || [];
  const campaigns: any[] = meta?.campaigns || [];
  const sum = meta?.summary || {};
  const headerInfo = PAGE_TITLES[mode];

  return (
    <>
      <Header title={headerInfo.title} subtitle={headerInfo.subtitle} />
      <main className="p-4 sm:p-6 lg:p-7 space-y-5 w-full mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#101526] tracking-tight">{headerInfo.title}</h1>
            <p className="text-xs text-slate-500 mt-0.5">{headerInfo.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mode === 'leads' && (
              <>
                <button onClick={() => setShowImport(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"><Upload className="w-3.5 h-3.5" /> Bulk Import</button>
                <button onClick={() => downloadWithAuth('/api/crm/leads/export/csv', 'netsec-crm-leads.csv')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"><Download className="w-3.5 h-3.5" /> Export CSV</button>
              </>
            )}
            <Link href="/crm/scraper" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-xs font-bold text-[#7157DB]">
              <Sparkles className="w-3.5 h-3.5" /> AI Scraper
            </Link>
            <button onClick={loadAll} className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
            {mode === 'companies' ? (
              <button onClick={() => setShowAddCompany(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white text-xs font-bold"><Plus className="w-4 h-4" /> Add Company</button>
            ) : (
              <Link href="/crm/leads/new" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white text-xs font-bold"><Plus className="w-4 h-4" /> Add Lead</Link>
            )}
          </div>
        </div>

        {apiError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3">
            <span><strong>API Connection Notice:</strong> {apiError}</span>
            <button onClick={loadAll} className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold">Retry</button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <NexusKpiCard label="Total Leads" value={sum.total_leads ?? leads.length} subtitle={`Avg Score: ${sum.avg_score ?? 0}/100`} icon={Database} variant="plum" badgeLabel="Table" href="/crm/leads" />
          <NexusKpiCard label="Won Deals" value={sum.won_deals ?? 0} subtitle={formatINR(sum.won_value ?? 0)} icon={Trophy} variant="emerald" badgeLabel="Table" href="/crm/leads" />
          <NexusKpiCard label="Qualified" value={sum.qualified_leads ?? 0} subtitle="Active deals" icon={Target} variant="blue" badgeLabel="Table" href="/crm/pipeline" />
          <NexusKpiCard label="Follow-Ups Due" value={sum.due_followups ?? 0} subtitle="Needs outreach" icon={Clock} variant="red" badgeLabel="Table" href="/crm/leads" />
          <NexusKpiCard label="Pipeline Value" value={formatINR(sum.pipeline_value ?? 0)} subtitle={`${sum.companies ?? 0} companies`} icon={IndianRupee} variant="orange" badgeLabel="Table" href="/crm/reports" />
        </div>

        {(mode === 'pipeline' || mode === 'leads') && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search company, contact, email, city..." className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#7157DB]" />
            </div>
            <select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 font-medium">
              <option value="All">All Stages</option>
              {stages.map((s) => <option key={s.stage_key} value={s.stage_key}>{s.label}</option>)}
            </select>
          </div>
        )}

        {/* Bulk Delete Bar */}
        {selectedIds.length > 0 && ['leads', 'companies', 'contacts'].includes(mode) && (
          <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#101526] text-white text-xs">
            <span className="font-bold">{selectedIds.length} record(s) selected</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleBulkDelete(`/api/crm/${mode}/bulk-delete`, mode)}
                className="px-3.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-red-700 font-bold flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Selected
              </button>
              <button onClick={() => setSelectedIds([])} className="px-3 py-1.5 rounded-lg bg-white/10 font-semibold">Cancel</button>
            </div>
          </div>
        )}

        {/* DASHBOARD / REPORTS */}
        {(mode === 'dashboard' || mode === 'reports') && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
              <h3 className="text-sm font-bold text-[#101526] mb-3">Pipeline by Stage</h3>
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={reports?.byStage || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="stage" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#7157DB" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
              <h3 className="text-sm font-bold text-[#101526] mb-3">Leads by Source</h3>
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={reports?.bySource || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="source" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#10B981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5">
              <h3 className="text-sm font-bold text-[#101526] mb-3">Recent Active Opportunities</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 text-[10px] font-bold uppercase text-slate-400">
                    <tr><th className="py-2">Company</th><th className="py-2">Contact</th><th className="py-2">Stage</th><th className="py-2">Score</th><th className="py-2 text-right">Value</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {leads.slice(0, 6).map((l) => (
                      <tr key={l.id} onClick={() => router.push(`/crm/leads/${l.id}`)} className="hover:bg-slate-50 cursor-pointer">
                        <td className="py-2.5 font-bold text-[#101526]">{l.company_name}</td>
                        <td className="py-2.5 text-slate-600">{l.contact_person || '—'}</td>
                        <td className="py-2.5"><span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold">{l.stage}</span></td>
                        <td className="py-2.5 font-bold text-[#7157DB]">{l.lead_score}</td>
                        <td className="py-2.5 text-right font-bold">{formatINR(l.deal_value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* PIPELINE KANBAN */}
        {mode === 'pipeline' && (
          <div className="flex gap-3.5 overflow-x-auto pb-4 min-h-[55vh]">
            {stages.map((st) => {
              const colLeads = leads.filter((l) => String(l.stage).toUpperCase() === st.stage_key.toUpperCase());
              const colVal = colLeads.reduce((a, b) => a + Number(b.deal_value || 0), 0);
              const isOver = dragOverStage === st.stage_key;
              return (
                <div
                  key={st.stage_key}
                  onDragOver={(e) => { e.preventDefault(); setDragOverStage(st.stage_key); }}
                  onDragLeave={() => setDragOverStage(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverStage(null);
                    const id = draggingId || Number(e.dataTransfer.getData('text/plain'));
                    if (id) handleMoveStage(id, st.stage_key);
                    setDraggingId(null);
                  }}
                  className={`w-[270px] shrink-0 rounded-2xl border flex flex-col ${isOver ? 'bg-purple-50 border-[#7157DB]' : 'bg-[#F4F6FB] border-slate-200/70'}`}
                >
                  <div className="px-3.5 py-3 border-b border-slate-200/60">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: st.color }} /><span className="text-xs font-bold text-[#101526]">{st.label}</span></div>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white border border-slate-200">{colLeads.length}</span>
                    </div>
                    <p className="text-[10px] font-semibold text-slate-400 mt-0.5">{formatINR(colVal)}</p>
                  </div>
                  <div className="p-2.5 space-y-2.5 flex-1 overflow-y-auto max-h-[60vh]">
                    {colLeads.map((lead) => (
                      <div key={lead.id} draggable onDragStart={(e) => { setDraggingId(lead.id); e.dataTransfer.setData('text/plain', String(lead.id)); }} onClick={() => router.push(`/crm/leads/${lead.id}`)} className="bg-white rounded-xl p-3 border border-slate-200/80 shadow-2xs hover:shadow-md cursor-pointer space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-bold text-slate-400">{lead.lead_code}</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 text-[#10B981]">{lead.lead_score} pts</span>
                        </div>
                        <h4 className="text-xs font-bold text-[#101526]">{lead.company_name}</h4>
                        <p className="text-[11px] text-slate-500">{lead.contact_person || '—'} · {lead.city || 'India'}</p>
                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-[11px]">
                          <span className="font-bold text-[#2E1A47]">{formatINR(lead.deal_value)}</span>
                          <span className="text-slate-400 text-[10px] truncate max-w-[110px]">{lead.lead_source}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* LEAD DATABASE TABLE with Bulk Select/Delete */}
        {mode === 'leads' && (
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200/70 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center">
                      <input type="checkbox" checked={leads.length > 0 && leads.every((l) => selectedIds.includes(l.id))} onChange={(e) => setSelectedIds(e.target.checked ? leads.map((l) => l.id) : [])} className="rounded border-slate-300" />
                    </th>
                    <th className="py-3 px-3">Company</th><th className="py-3 px-3">Contact</th><th className="py-3 px-3">Industry / City</th><th className="py-3 px-3">Stage</th><th className="py-3 px-3">Score</th><th className="py-3 px-3">Value</th><th className="py-3 px-3">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leads.length === 0 ? (
                    <tr><td colSpan={8} className="py-10 text-center text-slate-400">No leads found.</td></tr>
                  ) : leads.map((l) => {
                    const stColor = stages.find((s) => s.stage_key === l.stage)?.color || '#64748B';
                    return (
                      <tr key={l.id} onClick={() => router.push(`/crm/leads/${l.id}`)} className="hover:bg-slate-50 cursor-pointer">
                        <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={selectedIds.includes(l.id)} onChange={() => toggleSelect(l.id)} className="rounded border-slate-300" />
                        </td>
                        <td className="py-3 px-3"><div className="font-bold text-[#101526]">{l.company_name}</div><div className="text-[10px] font-mono text-slate-400">{l.lead_code}</div></td>
                        <td className="py-3 px-3"><div className="font-medium text-slate-800">{l.contact_person || '—'}</div><div className="text-[11px] text-slate-400">{l.business_email || l.business_phone}</div></td>
                        <td className="py-3 px-3 text-slate-600">{l.industry || '—'} · {l.city || '—'}</td>
                        <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                          <select value={l.stage} onChange={(e) => handleMoveStage(l.id, e.target.value)} className="text-[10px] font-bold text-white px-2.5 py-1 rounded-full cursor-pointer" style={{ backgroundColor: stColor }}>
                            {stages.map((s) => <option key={s.stage_key} value={s.stage_key} className="bg-white text-slate-900">{s.label}</option>)}
                          </select>
                        </td>
                        <td className="py-3 px-3 font-bold text-[#7157DB]">{l.lead_score}</td>
                        <td className="py-3 px-3 font-bold text-[#101526]">{formatINR(l.deal_value)}</td>
                        <td className="py-3 px-3 text-slate-500">{l.lead_source}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* COMPANIES — TABLE FORMAT with Bulk Select/Delete */}
        {mode === 'companies' && (
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200/70 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center">
                      <input type="checkbox" checked={companies.length > 0 && companies.every((c) => selectedIds.includes(c.id))} onChange={(e) => setSelectedIds(e.target.checked ? companies.map((c) => c.id) : [])} className="rounded border-slate-300" />
                    </th>
                    <th className="py-3 px-3">Company Name</th>
                    <th className="py-3 px-3">Industry</th>
                    <th className="py-3 px-3">Size</th>
                    <th className="py-3 px-3">Location</th>
                    <th className="py-3 px-3">Email</th>
                    <th className="py-3 px-3">Phone</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {companies.length === 0 ? (
                    <tr><td colSpan={8} className="py-10 text-center text-slate-400">No companies found.</td></tr>
                  ) : companies.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3 text-center">
                        <input type="checkbox" checked={selectedIds.includes(c.id)} onChange={() => toggleSelect(c.id)} className="rounded border-slate-300" />
                      </td>
                      <td className="py-3 px-3 font-bold text-[#101526]">{c.name}</td>
                      <td className="py-3 px-3 text-slate-600">{c.industry || 'Enterprise'}</td>
                      <td className="py-3 px-3 text-slate-600">{c.company_size || '—'}</td>
                      <td className="py-3 px-3 text-slate-600">{c.city || '—'}, {c.country || 'India'}</td>
                      <td className="py-3 px-3 text-[#2563EB]">{c.email || '—'}</td>
                      <td className="py-3 px-3 text-slate-600">{c.phone || '—'}</td>
                      <td className="py-3 px-3 text-right">
                        <button onClick={async () => { await apiJson(`/api/crm/companies/${c.id}`, { method: 'DELETE' }); loadAll(); }} className="text-slate-400 hover:text-[#DC2626]"><Trash2 className="w-3.5 h-3.5" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CONTACTS — TABLE with Bulk Select/Delete */}
        {mode === 'contacts' && (
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-3 w-10 text-center">
                    <input type="checkbox" checked={contacts.length > 0 && contacts.every((c) => selectedIds.includes(c.id))} onChange={(e) => setSelectedIds(e.target.checked ? contacts.map((c) => c.id) : [])} className="rounded border-slate-300" />
                  </th>
                  <th className="py-3 px-4">Name</th><th className="py-3 px-3">Company</th><th className="py-3 px-3">Email</th><th className="py-3 px-3">Phone</th><th className="py-3 px-3">Consent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contacts.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-slate-400">No contacts found.</td></tr>
                ) : contacts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 text-center"><input type="checkbox" checked={selectedIds.includes(c.id)} onChange={() => toggleSelect(c.id)} className="rounded border-slate-300" /></td>
                    <td className="py-3 px-4 font-bold text-[#101526]">{c.full_name}</td>
                    <td className="py-3 px-3 text-slate-600">{c.company_name}</td>
                    <td className="py-3 px-3 text-slate-600">{c.email}</td>
                    <td className="py-3 px-3 text-slate-600">{c.phone}</td>
                    <td className="py-3 px-3"><span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#10B981] text-[10px] font-bold">{c.consent_status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* AI LEAD ENGINE */}
        {mode === 'ai-leads' && (
          <div className="space-y-5">
            <div className="bg-[#101526] text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2"><Sparkles className="w-4 h-4 text-[#36C8AE]" /> AI Lead Discovery &amp; Campaign Engine</h3>
                <p className="text-xs text-slate-400 mt-1">Create custom ICP campaigns, launch lead discovery jobs, and enforce suppression compliance automatically.</p>
              </div>
              <Link href="/crm/scraper" className="px-4 py-2 rounded-xl bg-[#36C8AE] text-[#101526] text-xs font-bold shrink-0">Open AI Scraper →</Link>
            </div>

            {/* Create Campaign Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newCampaign.name.trim()) return;
                await apiJson('/api/crm/campaigns', { method: 'POST', body: JSON.stringify(newCampaign) });
                setNewCampaign({ name: '', industry: 'Cybersecurity', target_city: 'Mumbai', keywords: '', icp_size: '50-500' });
                showGlobalToast('Campaign Created', 'Saved to PostgreSQL', 'success');
                loadAll();
              }}
              className="bg-white rounded-2xl border border-slate-200/80 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs"
            >
              <input required value={newCampaign.name} onChange={(e) => setNewCampaign({ ...newCampaign, name: e.target.value })} placeholder="New campaign name *" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              <input value={newCampaign.industry} onChange={(e) => setNewCampaign({ ...newCampaign, industry: e.target.value })} placeholder="Industry" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              <input value={newCampaign.target_city} onChange={(e) => setNewCampaign({ ...newCampaign, target_city: e.target.value })} placeholder="Target city" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
              <input value={newCampaign.keywords} onChange={(e) => setNewCampaign({ ...newCampaign, keywords: e.target.value })} placeholder="Keywords (firewall, SOC)" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 lg:col-span-2" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#7157DB] hover:bg-[#5e46c4] text-white font-bold">+ Save Campaign</button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {campaigns.map((c) => (
                <div key={c.id} className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-[#101526]">{c.name}</h4>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-[#7157DB]">+{c.score_boost} pts</span>
                        <button onClick={async () => { await apiJson(`/api/crm/campaigns/${c.id}`, { method: 'DELETE' }); loadAll(); }} className="text-slate-300 hover:text-[#DC2626]"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">{c.industry} · ICP {c.icp_size}</p>
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">Keywords: {c.keywords}</p>
                    <span className="inline-block mt-2 text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">{c.status || 'Template'}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        try {
                          await apiJson('/api/crm/scraper/run', {
                            method: 'POST',
                            body: JSON.stringify({
                              job_name: `${c.name} Discovery`,
                              industry: c.industry,
                              city: c.target_city || '',
                              keywords: c.keywords || '',
                              target_urls: [],
                            }),
                          });
                          showGlobalToast('Discovery Complete', `Opened scraper results for ${c.name}`, 'success');
                          router.push('/crm/scraper');
                        } catch (err: any) {
                          showGlobalToast('Error', err.message, 'error');
                        }
                      }}
                      className="flex-1 py-2 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white text-xs font-bold"
                    >
                      Run Discovery →
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
              <h4 className="text-sm font-bold text-[#101526]">Compliance Suppression / Opt-Out List</h4>
              <form onSubmit={async (e) => { e.preventDefault(); if (!suppressInput.trim()) return; await apiJson('/api/crm/suppression', { method: 'POST', body: JSON.stringify({ email_or_domain: suppressInput.trim() }) }); setSuppressInput(''); apiJson('/api/crm/suppression').then(setSuppression); }} className="flex gap-2 max-w-lg">
                <input value={suppressInput} onChange={(e) => setSuppressInput(e.target.value)} placeholder="email@company.com or domain.com" className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50" />
                <button type="submit" className="px-4 py-1.5 rounded-xl bg-[#DC2626] text-white text-xs font-bold">Suppress</button>
              </form>
              <div className="flex flex-wrap gap-2">
                {suppression.length === 0 ? <p className="text-xs text-slate-400">No suppressed contacts or domains.</p> : suppression.map((s) => (
                  <span key={s.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-[#DC2626] text-xs font-semibold">
                    {s.email_or_domain}
                    <button onClick={() => apiJson(`/api/crm/suppression/${s.id}`, { method: 'DELETE' }).then(() => apiJson('/api/crm/suppression').then(setSuppression))}><X className="w-3 h-3" /></button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {showAddCompany && (
        <div className="fixed inset-0 z-[120] bg-[#101526]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateCompany} className="bg-white rounded-2xl w-full max-w-md p-6 space-y-3 shadow-2xl">
            <h3 className="text-sm font-bold text-[#101526]">Add Company</h3>
            <input required placeholder="Company Name *" value={newCompany.name} onChange={(e) => setNewCompany({ ...newCompany, name: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <input placeholder="Industry" value={newCompany.industry} onChange={(e) => setNewCompany({ ...newCompany, industry: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <input placeholder="City" value={newCompany.city} onChange={(e) => setNewCompany({ ...newCompany, city: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <input type="email" placeholder="Email" value={newCompany.email} onChange={(e) => setNewCompany({ ...newCompany, email: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddCompany(false)} className="px-4 py-2 text-xs border border-slate-200 rounded-xl">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-bold bg-[#2E1A47] text-white rounded-xl">Save</button>
            </div>
          </form>
        </div>
      )}

      {showImport && (
        <div className="fixed inset-0 z-[120] bg-[#101526]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-[#101526]">Bulk Import Leads (CSV)</h3>
            <textarea rows={6} value={importCsv} onChange={(e) => setImportCsv(e.target.value)} className="w-full font-mono text-[11px] p-3 rounded-xl border border-slate-200 bg-slate-50" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowImport(false)} className="px-4 py-2 text-xs border border-slate-200 rounded-xl">Cancel</button>
              <button onClick={handleBulkImport} className="px-5 py-2 text-xs font-bold bg-[#10B981] text-white rounded-xl">Import Now</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
