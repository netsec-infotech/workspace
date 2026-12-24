'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import { Sliders, RefreshCw, CheckCircle2, AlertCircle, Save } from 'lucide-react';
import { apiJson } from '@/lib/api';

export default function CrmSettingsPage() {
  const [rules, setRules] = useState<any>({ weight_email: 15, weight_phone: 10, weight_website: 10, weight_requirements: 20, weight_deal_value: 20, weight_industry_fit: 15 });
  const [integrations, setIntegrations] = useState<any[]>([]);

  const loadAll = useCallback(async () => {
    const [r, i] = await Promise.all([
      apiJson('/api/crm/r2/scoring-rules').catch(() => null),
      apiJson('/api/crm/r2/integrations/status').catch(() => []),
    ]);
    if (r) setRules(r);
    setIntegrations(Array.isArray(i) ? i : []);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleSaveRules = async () => {
    await apiJson('/api/crm/r2/scoring-rules', { method: 'PUT', body: JSON.stringify(rules) });
    showGlobalToast('Saved', 'Scoring weights updated', 'success');
  };

  const handleRecalc = async () => {
    const res = await apiJson('/api/crm/r2/scoring/recalculate', { method: 'POST' });
    showGlobalToast('Recalculated', `Updated scores & grades for ${res.recalculated} leads`, 'success');
  };

  return (
    <>
      <Header title="CRM Settings & Integrations" subtitle="Configure AI lead scoring weights & monitor external provider readiness" />
      <main className="p-4 sm:p-6 lg:p-7 space-y-6 w-full mx-auto text-xs">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-[#101526] flex items-center gap-2"><Sliders className="w-4 h-4 text-[#7157DB]" /> Lead Scoring Weights</h3>
            <div className="flex gap-2">
              <button onClick={handleRecalc} className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" /> Recalculate All Leads</button>
              <button onClick={handleSaveRules} className="px-4 py-2 rounded-xl bg-[#2E1A47] text-white font-bold flex items-center gap-1.5"><Save className="w-3.5 h-3.5" /> Save Weights</button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              ['weight_email', 'Business Email'],
              ['weight_phone', 'Business Phone'],
              ['weight_website', 'Website'],
              ['weight_requirements', 'Requirements'],
              ['weight_deal_value', 'Deal Value'],
              ['weight_industry_fit', 'Industry Fit'],
            ].map(([k, label]) => (
              <div key={k} className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">{label}</label>
                <input type="number" min="0" max="50" value={rules[k] ?? 0} onChange={(e) => setRules({ ...rules, [k]: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold" />
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
          <h3 className="text-sm font-bold text-[#101526]">External Integration Adapters Status</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {integrations.map((intg) => {
              const ok = intg.status === 'operational' || intg.status === 'configured';
              return (
                <div key={intg.key} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#101526]">{intg.name}</span>
                    {ok ? <CheckCircle2 className="w-4 h-4 text-[#10B981]" /> : <AlertCircle className="w-4 h-4 text-[#F97316]" />}
                  </div>
                  <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${ok ? 'bg-emerald-100 text-[#10B981]' : 'bg-amber-100 text-amber-800'}`}>
                    {intg.status.replace('_', ' ')}
                  </span>
                  {intg.requiredEnv?.length > 0 && !ok && (
                    <p className="text-[10px] text-slate-500 font-mono">Required env: {intg.requiredEnv.join(', ')}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </>
  );
}
