'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import { Zap, Play, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { apiJson } from '@/lib/api';

export default function CrmAutomationsPage() {
  const [rules, setRules] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [form, setForm] = useState({ name: '', trigger_event: 'lead_created', action_type: 'create_notification', condition_field: 'lead_score', condition_operator: '>=', condition_value: '75' });

  const loadAll = useCallback(async () => {
    const [r, l] = await Promise.all([
      apiJson('/api/crm/r2/automations').catch(() => []),
      apiJson('/api/crm/r2/automations/logs').catch(() => []),
    ]);
    setRules(Array.isArray(r) ? r : []);
    setLogs(Array.isArray(l) ? l : []);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleRunOverdue = async () => {
    const res = await apiJson('/api/crm/r2/automations/run-overdue', { method: 'POST' });
    showGlobalToast('Automation Executed', `Scanned ${res.scanned} overdue lead(s), triggered ${res.triggered} new alert(s)`, 'success');
    loadAll();
  };

  return (
    <>
      <Header title="CRM Sales Automations" subtitle="Trigger → Condition → Action rules with idempotent logs" />
      <main className="p-4 sm:p-6 lg:p-7 space-y-5 w-full mx-auto text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold text-[#101526] flex items-center gap-2"><Zap className="w-5 h-5 text-[#7157DB]" /> Automation Rules &amp; Logs</h1>
          <button onClick={handleRunOverdue} className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white font-bold flex items-center gap-1.5">
            <Play className="w-3.5 h-3.5" /> Run Overdue Check Now
          </button>
        </div>

        <form onSubmit={async (e) => { e.preventDefault(); await apiJson('/api/crm/r2/automations', { method: 'POST', body: JSON.stringify(form) }); setForm({ ...form, name: '' }); loadAll(); showGlobalToast('Rule Created', 'Active immediately', 'success'); }} className="bg-white rounded-2xl border border-slate-200/80 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Rule name *" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <select value={form.trigger_event} onChange={(e) => setForm({ ...form, trigger_event: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
            <option value="lead_created">Lead Created</option><option value="stage_changed">Stage Changed</option><option value="followup_overdue">Follow-Up Overdue</option><option value="deal_won">Deal Won</option>
          </select>
          <select value={form.action_type} onChange={(e) => setForm({ ...form, action_type: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
            <option value="create_notification">Create Notification</option><option value="create_task">Create Task</option><option value="draft_email">Draft Email</option>
          </select>
          <input value={form.condition_value} onChange={(e) => setForm({ ...form, condition_value: e.target.value })} placeholder="Threshold (e.g. 75)" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#2E1A47] text-white font-bold flex items-center justify-center gap-1"><Plus className="w-4 h-4" /> Add Rule</button>
        </form>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#101526]">Active Rules ({rules.length})</h3>
            {rules.map((r) => (
              <div key={r.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-[#101526]">{r.name}</div>
                  <div className="text-[11px] text-slate-500">Trigger: <strong>{r.trigger_event}</strong> → Action: <strong>{r.action_type}</strong> · Runs: {r.run_count}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={async () => { await apiJson(`/api/crm/r2/automations/${r.id}`, { method: 'PATCH', body: JSON.stringify({ is_active: !r.is_active }) }); loadAll(); }} className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${r.is_active ? 'bg-emerald-100 text-[#10B981]' : 'bg-slate-200 text-slate-600'}`}>{r.is_active ? 'Active' : 'Paused'}</button>
                  <button onClick={async () => { await apiJson(`/api/crm/r2/automations/${r.id}`, { method: 'DELETE' }); loadAll(); }} className="text-slate-400 hover:text-[#DC2626]"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#101526]">Execution Logs ({logs.length})</h3>
            <div className="space-y-2 max-h-[380px] overflow-y-auto">
              {logs.length === 0 ? <p className="text-slate-400 text-center py-6">No executions yet. Click &quot;Run Overdue Check Now&quot; to execute.</p> : logs.map((l) => (
                <div key={l.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#101526]">{l.rule_name}</p>
                    <p className="text-[11px] text-slate-500">{l.details}</p>
                    <span className="text-[10px] text-slate-400">{new Date(l.executed_at).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
