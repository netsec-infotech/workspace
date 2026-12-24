'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import { Trophy, Target, Plus } from 'lucide-react';
import { apiJson } from '@/lib/api';

export default function CrmTeamPage() {
  const [data, setData] = useState<{ leaderboard: any[]; targets: any[] }>({ leaderboard: [], targets: [] });
  const [form, setForm] = useState({ salesperson_name: '', target_month: new Date().toISOString().slice(0, 7), revenue_target: '1000000', leads_target: '20', deals_target: '5' });

  const loadAll = useCallback(async () => {
    const res = await apiJson('/api/crm/r2/team-performance').catch(() => ({ leaderboard: [], targets: [] }));
    setData(res);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  return (
    <>
      <Header title="Sales Team & Targets" subtitle="Leaderboard, pipeline ownership & monthly revenue quotas" />
      <main className="p-4 sm:p-6 lg:p-7 space-y-5 w-full mx-auto text-xs">
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-[#101526] flex items-center gap-2"><Trophy className="w-4 h-4 text-[#F97316]" /> Sales Executive Leaderboard</div>
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
              <tr><th className="py-3 px-4">Salesperson</th><th className="py-3 px-3">Total Leads</th><th className="py-3 px-3">Qualified</th><th className="py-3 px-3">Won Deals</th><th className="py-3 px-3">Won Revenue</th><th className="py-3 px-3">Pipeline Value</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data.leaderboard || []).map((r) => (
                <tr key={r.salesperson} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-[#101526]">{r.salesperson}</td>
                  <td className="py-3 px-3">{r.total_leads}</td>
                  <td className="py-3 px-3">{r.qualified}</td>
                  <td className="py-3 px-3 font-bold text-[#10B981]">{r.won_deals}</td>
                  <td className="py-3 px-3 font-bold text-[#2E1A47]">₹{Number(r.won_value).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3">₹{Number(r.pipeline_value).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={async (e) => { e.preventDefault(); await apiJson('/api/crm/r2/targets', { method: 'POST', body: JSON.stringify(form) }); setForm({ ...form, salesperson_name: '' }); showGlobalToast('Target Saved', 'Monthly quota updated', 'success'); loadAll(); }} className="bg-white rounded-2xl border border-slate-200/80 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input required value={form.salesperson_name} onChange={(e) => setForm({ ...form, salesperson_name: e.target.value })} placeholder="Salesperson name *" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <input required type="month" value={form.target_month} onChange={(e) => setForm({ ...form, target_month: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <input type="number" value={form.revenue_target} onChange={(e) => setForm({ ...form, revenue_target: e.target.value })} placeholder="Revenue target (INR)" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <input type="number" value={form.deals_target} onChange={(e) => setForm({ ...form, deals_target: e.target.value })} placeholder="Deals target" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#2E1A47] text-white font-bold flex items-center justify-center gap-1"><Plus className="w-4 h-4" /> Set Target</button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(data.targets || []).map((t) => (
            <div key={t.id} className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1">
              <div className="flex items-center justify-between"><span className="font-bold text-[#101526]">{t.salesperson_name}</span><Target className="w-4 h-4 text-[#7157DB]" /></div>
              <p className="text-[11px] text-slate-500">Month: {t.target_month}</p>
              <p className="text-sm font-extrabold text-[#2E1A47]">₹{Number(t.revenue_target).toLocaleString('en-IN')}</p>
              <p className="text-[11px] text-slate-400">Leads: {t.leads_target} · Deals: {t.deals_target}</p>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
