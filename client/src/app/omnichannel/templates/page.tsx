'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import { Plus, Trash2 } from 'lucide-react';
import { apiJson } from '@/lib/api';

export default function OmnichannelTemplatesPage() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [form, setForm] = useState({ name: '', channel_type: 'whatsapp', category: 'Sales', body: '' });

  const loadAll = useCallback(async () => {
    const data = await apiJson('/api/omnichannel/templates').catch(() => []);
    setTemplates(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  return (
    <>
      <Header title="Message Templates" subtitle="Approved quick-replies for WhatsApp, Email & Live Chat" />
      <main className="p-4 sm:p-6 lg:p-7 space-y-5 w-full mx-auto text-xs">
        <form onSubmit={async (e) => { e.preventDefault(); await apiJson('/api/omnichannel/templates', { method: 'POST', body: JSON.stringify(form) }); setForm({ name: '', channel_type: 'whatsapp', category: 'Sales', body: '' }); showGlobalToast('Saved', 'Template created', 'success'); loadAll(); }} className="bg-white rounded-2xl border border-[#E7EAF1] p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Template name *" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            <select value={form.channel_type} onChange={(e) => setForm({ ...form, channel_type: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="webchat">Live Chat</option></select>
            <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Category" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          </div>
          <textarea required rows={3} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Message body (supports {{name}}, {{company}})" className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#292052] text-white font-bold flex items-center gap-1.5"><Plus className="w-4 h-4" /> Save Template</button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((t) => (
            <div key={t.id} className="bg-white rounded-2xl border border-[#E7EAF1] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-[#172033]">{t.name}</h4>
                <button onClick={async () => { await apiJson(`/api/omnichannel/templates/${t.id}`, { method: 'DELETE' }); loadAll(); }} className="text-slate-300 hover:text-[#DC2626]"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
              <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-[#7157DB] uppercase">{t.channel_type}</span>
              <p className="text-slate-600 text-[11px] leading-relaxed">{t.body}</p>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
