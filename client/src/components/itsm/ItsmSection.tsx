'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import NexusKpiCard from '@/components/NexusKpiCard';
import {
  Ticket,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Server,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  BookOpen,
  Trash2,
  X,
  ShieldCheck,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { apiJson } from '@/lib/api';

export type ItsmMode =
  | 'dashboard'
  | 'tickets'
  | 'unassigned'
  | 'incidents'
  | 'sla'
  | 'assets'
  | 'kb'
  | 'portal'
  | 'reports';

const TITLES: Record<ItsmMode, { title: string; subtitle: string }> = {
  dashboard: { title: 'IT Service Desk & Ticketing Portal', subtitle: 'Real-time support queue, SLA compliance & infrastructure overview' },
  tickets: { title: 'All Tickets', subtitle: 'Manage support requests, assignments, statuses and AI triage' },
  unassigned: { title: 'Unassigned Queue', subtitle: 'Incoming tickets awaiting technician assignment' },
  incidents: { title: 'Incident Management', subtitle: 'Critical and high-priority operational incidents' },
  sla: { title: 'SLA Management', subtitle: 'Response and resolution targets by priority tier' },
  assets: { title: 'IT Asset Management', subtitle: 'Hardware, firewalls, servers and infrastructure inventory' },
  kb: { title: 'Knowledge Base', subtitle: 'Troubleshooting SOPs, runbooks and security playbooks' },
  portal: { title: 'Customer Self-Service Portal', subtitle: 'Submit a new support ticket or service request' },
  reports: { title: 'Service Desk Reports', subtitle: 'Ticket volume, priority mix and category breakdown' },
};

const COLORS = ['#7157DB', '#10B981', '#2563EB', '#F97316', '#DC2626', '#2E1A47'];

export default function ItsmSection({ mode }: { mode: ItsmMode }) {
  const router = useRouter();
  const [meta, setMeta] = useState<any>(null);
  const [tickets, setTickets] = useState<any[]>([]);
  const [reports, setReports] = useState<any>(null);
  const [slas, setSlas] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [articles, setArticles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Triage drawer
  const [activeTicket, setActiveTicket] = useState<any>(null);
  const [aiResult, setAiResult] = useState<any>(null);

  // Forms
  const [newTicket, setNewTicket] = useState({ title: '', client_name: '', priority: 'Medium', category: 'IT Support', description: '' });
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [newAsset, setNewAsset] = useState({ asset_tag: '', name: '', asset_type: 'Server', vendor: '', ip_address: '', location: 'Vadodara DC' });
  const [showNewAsset, setShowNewAsset] = useState(false);
  const [newKb, setNewKb] = useState({ title: '', category: 'Network', content: '' });
  const [showNewKb, setShowNewKb] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [m, t] = await Promise.all([
        apiJson('/api/itsm/meta'),
        apiJson('/api/tickets'),
      ]);
      setMeta(m);
      setTickets(Array.isArray(t) ? t : []);

      if (mode === 'dashboard' || mode === 'reports') apiJson('/api/itsm/reports').then(setReports).catch(() => {});
      if (mode === 'sla') apiJson('/api/itsm/sla-policies').then(setSlas).catch(() => {});
      if (mode === 'assets') apiJson('/api/itsm/assets').then(setAssets).catch(() => {});
      if (mode === 'kb') apiJson('/api/itsm/kb').then(setArticles).catch(() => {});
    } catch (err: any) {
      showGlobalToast('ITSM Error', err.message || 'Failed to load service desk data', 'error');
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const filteredTickets = tickets.filter((t) => {
    if (mode === 'unassigned') {
      const a = String(t.assigned_to || '').trim().toLowerCase();
      if (a && a !== 'unassigned') return false;
    }
    if (mode === 'incidents') {
      if (!['urgent', 'critical', 'high'].includes(String(t.priority || '').toLowerCase())) return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      if (!`${t.ticket_no} ${t.title} ${t.client_name} ${t.category}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiJson('/api/tickets', { method: 'POST', body: JSON.stringify(newTicket) });
      setShowNewTicket(false);
      setNewTicket({ title: '', client_name: '', priority: 'Medium', category: 'IT Support', description: '' });
      loadAll();
      showGlobalToast('Ticket Submitted', 'Created in IT Service Desk queue', 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    }
  };

  const handleUpdateTicketStatus = async (t: any, status: string) => {
    await apiJson(`/api/tickets/${t.id}`, { method: 'PUT', body: JSON.stringify({ ...t, status }) });
    loadAll();
    showGlobalToast('Status Updated', `${t.ticket_no} → ${status}`, 'success');
  };

  const handleBulkDelete = async (endpoint: string, label: string) => {
    if (!selectedIds.length) return;
    if (!confirm(`Delete ${selectedIds.length} selected ${label}?`)) return;
    try {
      const res = await apiJson(endpoint, { method: 'POST', body: JSON.stringify({ ids: selectedIds }) });
      setSelectedIds([]);
      loadAll();
      showGlobalToast('Deleted', `Removed ${res.deleted || selectedIds.length} ${label}`, 'success');
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleClassify = async (t: any) => {
    router.push(`/itsm/tickets/${t.id}`);
  };

  const tm = meta?.tickets || {};
  const info = TITLES[mode];

  return (
    <>
      <Header title={info.title} subtitle={info.subtitle} />

      <main className="p-4 sm:p-6 lg:p-7 space-y-5 w-full mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#101526] tracking-tight">{info.title}</h1>
            <p className="text-xs text-slate-500 mt-0.5">{info.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={loadAll} className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            {mode === 'assets' ? (
              <button onClick={() => setShowNewAsset(true)} className="px-4 py-2 rounded-xl bg-[#2E1A47] text-white text-xs font-bold flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Add Asset
              </button>
            ) : mode === 'kb' ? (
              <button onClick={() => setShowNewKb(true)} className="px-4 py-2 rounded-xl bg-[#2E1A47] text-white text-xs font-bold flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> New Article
              </button>
            ) : (
              <button onClick={() => setShowNewTicket(true)} className="px-4 py-2 rounded-xl bg-[#2E1A47] text-white text-xs font-bold flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> New Ticket
              </button>
            )}
          </div>
        </div>

        {/* KPI Cards Row — 100% matching reference screenshot */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <NexusKpiCard label="Total Tickets" value={tm.total ?? tickets.length} subtitle="All recorded tickets" icon={Ticket} variant="plum" badgeLabel="Table" href="/itsm/tickets" />
          <NexusKpiCard label="Resolved" value={tm.resolved_count ?? 0} subtitle="Closed within SLA" icon={CheckCircle2} variant="emerald" badgeLabel="Table" href="/itsm/tickets" />
          <NexusKpiCard label="Open Queue" value={tm.open_count ?? 0} subtitle="Active tickets" icon={Clock} variant="blue" badgeLabel="Table" href="/itsm/tickets" />
          <NexusKpiCard label="Critical / High" value={tm.critical_count ?? 0} subtitle="Priority incidents" icon={AlertTriangle} variant="red" badgeLabel="Table" href="/itsm/incidents" />
          <NexusKpiCard label="IT Assets" value={meta?.assets?.total ?? 0} subtitle={`${meta?.kbArticles ?? 0} KB articles`} icon={Server} variant="orange" badgeLabel="Table" href="/itsm/assets" />
        </div>

        {/* DASHBOARD / REPORTS */}
        {(mode === 'dashboard' || mode === 'reports') && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
              <h3 className="text-sm font-bold text-[#101526] mb-3">Tickets by Status</h3>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={reports?.byStatus || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
              <h3 className="text-sm font-bold text-[#101526] mb-3">Tickets by Priority</h3>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={reports?.byPriority || []} dataKey="count" nameKey="priority" innerRadius={55} outerRadius={88} paddingAngle={3}>
                      {(reports?.byPriority || []).map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5">
              <h3 className="text-sm font-bold text-[#101526] mb-3">Recent Service Desk Queue</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 text-[10px] font-bold uppercase text-slate-400">
                    <tr><th className="py-2">Ticket</th><th className="py-2">Client</th><th className="py-2">Priority</th><th className="py-2">Status</th><th className="py-2 text-right">Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tickets.slice(0, 6).map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="py-2.5"><span className="font-mono text-[10px] text-slate-400 mr-2">{t.ticket_no}</span><span className="font-semibold text-[#101526]">{t.title}</span></td>
                        <td className="py-2.5 text-slate-600">{t.client_name || 'Internal'}</td>
                        <td className="py-2.5"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700">{t.priority}</span></td>
                        <td className="py-2.5"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">{t.status}</span></td>
                        <td className="py-2.5 text-right">
                          <button onClick={() => handleClassify(t)} className="text-[11px] font-semibold text-[#7157DB] hover:underline inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" /> AI Triage
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TICKETS / UNASSIGNED / INCIDENTS */}
        {(mode === 'tickets' || mode === 'unassigned' || mode === 'incidents') && (
          <div className="space-y-3">
            {selectedIds.length > 0 && (
              <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#101526] text-white text-xs">
                <span className="font-bold">{selectedIds.length} ticket(s) selected</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleBulkDelete('/api/itsm/tickets/bulk-delete', 'ticket(s)')} className="px-3.5 py-1.5 rounded-lg bg-[#DC2626] font-bold flex items-center gap-1.5">
                    <Trash2 className="w-3.5 h-3.5" /> Delete Selected
                  </button>
                  <button onClick={() => setSelectedIds([])} className="px-3 py-1.5 rounded-lg bg-white/10 font-semibold">Cancel</button>
                </div>
              </div>
            )}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3 flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 ml-1" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tickets by number, title, client, category..." className="flex-1 text-xs py-1 focus:outline-none" />
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-3 w-10 text-center">
                        <input type="checkbox" checked={filteredTickets.length > 0 && filteredTickets.every((t) => selectedIds.includes(t.id))} onChange={(e) => setSelectedIds(e.target.checked ? filteredTickets.map((t) => t.id) : [])} className="rounded border-slate-300" />
                      </th>
                      <th className="py-3 px-3">Ticket</th><th className="py-3 px-3">Client</th><th className="py-3 px-3">Category</th><th className="py-3 px-3">Priority</th><th className="py-3 px-3">Assignee</th><th className="py-3 px-3">Status</th><th className="py-3 px-3 text-right">Workspace</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTickets.length === 0 ? (
                      <tr><td colSpan={8} className="py-10 text-center text-slate-400">No tickets match this queue.</td></tr>
                    ) : filteredTickets.map((t) => (
                      <tr key={t.id} onClick={() => router.push(`/itsm/tickets/${t.id}`)} className="hover:bg-slate-50 cursor-pointer">
                        <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={selectedIds.includes(t.id)} onChange={() => toggleSelect(t.id)} className="rounded border-slate-300" />
                        </td>
                        <td className="py-3 px-3"><div className="font-bold text-[#101526]">{t.title}</div><div className="text-[10px] font-mono text-slate-400">{t.ticket_no}</div></td>
                        <td className="py-3 px-3 text-slate-600">{t.client_name || 'Internal'}</td>
                        <td className="py-3 px-3 text-slate-600">{t.category || 'General'}</td>
                        <td className="py-3 px-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${/urgent|critical/i.test(t.priority) ? 'bg-rose-50 text-[#DC2626]' : /high/i.test(t.priority) ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'}`}>{t.priority}</span></td>
                        <td className="py-3 px-3 text-slate-600">{t.assigned_to || 'Unassigned'}</td>
                        <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                          <select value={t.status} onChange={(e) => handleUpdateTicketStatus(t, e.target.value)} className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold bg-white">
                            {['Open', 'In Progress', 'Pending', 'Resolved', 'Closed'].map((st) => <option key={st} value={st}>{st}</option>)}
                          </select>
                        </td>
                        <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <Link href={`/itsm/tickets/${t.id}`} className="px-2.5 py-1 rounded-lg bg-purple-50 text-[#7157DB] font-bold text-[10px] hover:bg-purple-100 inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" /> Open
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* SLA POLICIES */}
        {mode === 'sla' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {slas.map((s) => (
              <div key={s.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-full bg-purple-50 text-[#7157DB] text-[10px] font-bold">{s.priority}</span>
                  <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                </div>
                <h4 className="text-sm font-bold text-[#101526]">{s.name}</h4>
                <div className="text-xs text-slate-600 pt-1 space-y-1">
                  <p>First Response: <strong>{s.response_minutes} min</strong></p>
                  <p>Resolution Target: <strong>{Math.round(s.resolution_minutes / 60)} hrs</strong></p>
                  <p className="text-[11px] text-slate-400">{s.business_hours_only ? 'Business hours only' : '24x7 Coverage'}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* IT ASSETS */}
        {mode === 'assets' && (
          <div className="space-y-3">
            {selectedIds.length > 0 && (
              <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#101526] text-white text-xs">
                <span className="font-bold">{selectedIds.length} asset(s) selected</span>
                <button onClick={() => handleBulkDelete('/api/itsm/assets/bulk-delete', 'asset(s)')} className="px-3.5 py-1.5 rounded-lg bg-[#DC2626] font-bold flex items-center gap-1.5"><Trash2 className="w-3.5 h-3.5" /> Delete Selected</button>
              </div>
            )}
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center"><input type="checkbox" checked={assets.length > 0 && assets.every((a) => selectedIds.includes(a.id))} onChange={(e) => setSelectedIds(e.target.checked ? assets.map((a) => a.id) : [])} className="rounded border-slate-300" /></th>
                    <th className="py-3 px-4">Asset</th><th className="py-3 px-3">Type</th><th className="py-3 px-3">Vendor / Model</th><th className="py-3 px-3">IP Address</th><th className="py-3 px-3">Location</th><th className="py-3 px-3">Status</th><th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assets.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3 text-center"><input type="checkbox" checked={selectedIds.includes(a.id)} onChange={() => toggleSelect(a.id)} className="rounded border-slate-300" /></td>
                      <td className="py-3 px-4"><div className="font-bold text-[#101526]">{a.name}</div><div className="text-[10px] font-mono text-slate-400">{a.asset_tag}</div></td>
                      <td className="py-3 px-3 text-slate-600">{a.asset_type}</td>
                      <td className="py-3 px-3 text-slate-600">{a.vendor} {a.model}</td>
                      <td className="py-3 px-3 font-mono text-slate-600">{a.ip_address || '—'}</td>
                      <td className="py-3 px-3 text-slate-600">{a.location}</td>
                      <td className="py-3 px-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${a.status === 'Active' ? 'bg-emerald-50 text-[#10B981]' : 'bg-amber-50 text-amber-700'}`}>{a.status}</span></td>
                      <td className="py-3 px-3 text-right"><button onClick={async () => { await apiJson(`/api/itsm/assets/${a.id}`, { method: 'DELETE' }); loadAll(); }} className="text-slate-400 hover:text-[#DC2626]"><Trash2 className="w-3.5 h-3.5" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* KNOWLEDGE BASE */}
        {mode === 'kb' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {articles.map((k) => (
              <div key={k.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#2563EB] text-[10px] font-bold">{k.category}</span>
                  <BookOpen className="w-4 h-4 text-slate-400" />
                </div>
                <h4 className="text-sm font-bold text-[#101526]">{k.title}</h4>
                <pre className="whitespace-pre-wrap font-sans text-xs text-slate-600 leading-relaxed">{k.content}</pre>
              </div>
            ))}
          </div>
        )}

        {/* CUSTOMER SELF-SERVICE PORTAL */}
        {mode === 'portal' && (
          <form onSubmit={handleCreateTicket} className="bg-white rounded-2xl border border-slate-200/80 p-6 max-w-2xl space-y-4">
            <h3 className="text-base font-bold text-[#101526]">Submit a Support Request</h3>
            <p className="text-xs text-slate-500">Requests enter the NetSec IT Service Desk immediately and are assigned SLA timers.</p>
            <input required placeholder="Subject / Issue Title *" value={newTicket.title} onChange={(e) => setNewTicket({ ...newTicket, title: e.target.value })} className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input placeholder="Company / Client Name" value={newTicket.client_name} onChange={(e) => setNewTicket({ ...newTicket, client_name: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200" />
              <select value={newTicket.category} onChange={(e) => setNewTicket({ ...newTicket, category: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                <option>IT Support</option><option>Cybersecurity</option><option>Network</option><option>Cloud</option><option>Access Control</option>
              </select>
              <select value={newTicket.priority} onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                <option>Low</option><option>Medium</option><option>High</option><option>Urgent</option>
              </select>
            </div>
            <textarea rows={4} placeholder="Describe the issue, affected devices, or error messages..." value={newTicket.description} onChange={(e) => setNewTicket({ ...newTicket, description: e.target.value })} className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200" />
            <button type="submit" className="px-6 py-2.5 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white text-xs font-bold">Submit Ticket</button>
          </form>
        )}
      </main>

      {/* Modals */}
      {showNewTicket && (
        <div className="fixed inset-0 z-[120] bg-[#101526]/60 flex items-center justify-center p-4">
          <form onSubmit={handleCreateTicket} className="bg-white rounded-2xl w-full max-w-lg p-6 space-y-3 shadow-2xl">
            <div className="flex justify-between items-center"><h3 className="text-sm font-bold">Create Ticket</h3><button type="button" onClick={() => setShowNewTicket(false)}><X className="w-4 h-4" /></button></div>
            <input required placeholder="Ticket Title *" value={newTicket.title} onChange={(e) => setNewTicket({ ...newTicket, title: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <input placeholder="Client Name" value={newTicket.client_name} onChange={(e) => setNewTicket({ ...newTicket, client_name: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200" />
              <select value={newTicket.priority} onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200"><option>Low</option><option>Medium</option><option>High</option><option>Urgent</option></select>
            </div>
            <textarea rows={3} placeholder="Description..." value={newTicket.description} onChange={(e) => setNewTicket({ ...newTicket, description: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowNewTicket(false)} className="px-4 py-2 text-xs border rounded-xl">Cancel</button><button type="submit" className="px-4 py-2 text-xs font-bold bg-[#2E1A47] text-white rounded-xl">Create</button></div>
          </form>
        </div>
      )}

      {showNewAsset && (
        <div className="fixed inset-0 z-[120] bg-[#101526]/60 flex items-center justify-center p-4">
          <form onSubmit={async (e) => { e.preventDefault(); await apiJson('/api/itsm/assets', { method: 'POST', body: JSON.stringify(newAsset) }); setShowNewAsset(false); loadAll(); }} className="bg-white rounded-2xl w-full max-w-md p-6 space-y-3 shadow-2xl">
            <h3 className="text-sm font-bold">Add IT Asset</h3>
            <input required placeholder="Asset Tag (e.g. AST-010) *" value={newAsset.asset_tag} onChange={(e) => setNewAsset({ ...newAsset, asset_tag: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <input required placeholder="Asset Name *" value={newAsset.name} onChange={(e) => setNewAsset({ ...newAsset, name: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <input placeholder="IP Address" value={newAsset.ip_address} onChange={(e) => setNewAsset({ ...newAsset, ip_address: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowNewAsset(false)} className="px-4 py-2 text-xs border rounded-xl">Cancel</button><button type="submit" className="px-4 py-2 text-xs font-bold bg-[#2E1A47] text-white rounded-xl">Save Asset</button></div>
          </form>
        </div>
      )}

      {showNewKb && (
        <div className="fixed inset-0 z-[120] bg-[#101526]/60 flex items-center justify-center p-4">
          <form onSubmit={async (e) => { e.preventDefault(); await apiJson('/api/itsm/kb', { method: 'POST', body: JSON.stringify(newKb) }); setShowNewKb(false); loadAll(); }} className="bg-white rounded-2xl w-full max-w-lg p-6 space-y-3 shadow-2xl">
            <h3 className="text-sm font-bold">New Knowledge Base Article</h3>
            <input required placeholder="Title *" value={newKb.title} onChange={(e) => setNewKb({ ...newKb, title: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <input placeholder="Category" value={newKb.category} onChange={(e) => setNewKb({ ...newKb, category: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <textarea required rows={5} placeholder="Troubleshooting steps..." value={newKb.content} onChange={(e) => setNewKb({ ...newKb, content: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200" />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowNewKb(false)} className="px-4 py-2 text-xs border rounded-xl">Cancel</button><button type="submit" className="px-4 py-2 text-xs font-bold bg-[#2E1A47] text-white rounded-xl">Publish</button></div>
          </form>
        </div>
      )}

      {activeTicket && (
        <div className="fixed inset-0 z-[110] bg-[#101526]/45 flex justify-end">
          <div className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 p-6 space-y-4 overflow-y-auto text-xs">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <span className="font-mono font-bold bg-[#2E1A47] text-white px-2 py-0.5 rounded">{activeTicket.ticket_no}</span>
              <button onClick={() => setActiveTicket(null)}><X className="w-4 h-4" /></button>
            </div>
            <h3 className="text-base font-bold text-[#101526]">{activeTicket.title}</h3>
            {aiResult ? (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
                  <p className="font-bold text-[#7157DB] mb-1">AI Triage Suggestion (Human Approval Required)</p>
                  <p>Suggested Priority: <strong>{aiResult.suggestedPriority}</strong></p>
                  <p>Suggested Category: <strong>{aiResult.suggestedCategory}</strong></p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="font-bold text-slate-700 mb-1">Draft Response</p>
                  <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-600">{aiResult.draftReply}</pre>
                </div>
              </div>
            ) : (
              <p className="text-slate-400">Analyzing ticket...</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
