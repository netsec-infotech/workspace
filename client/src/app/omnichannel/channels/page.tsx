'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import { CheckCircle2, AlertCircle, RefreshCw, Copy } from 'lucide-react';
import { apiJson } from '@/lib/api';

export default function OmnichannelChannelsPage() {
  const [channels, setChannels] = useState<any[]>([]);

  const loadChannels = useCallback(async () => {
    const data = await apiJson('/api/omnichannel/channels').catch(() => []);
    setChannels(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => { loadChannels(); }, [loadChannels]);

  const verify = async (id: number) => {
    const res = await apiJson(`/api/omnichannel/channels/${id}/verify`, { method: 'POST' });
    showGlobalToast(res.channel, res.message, res.verified ? 'success' : 'warning');
    loadChannels();
  };

  const widgetSnippet = `<script src="${typeof window !== 'undefined' ? window.location.origin : 'https://workspace.netsecinfotech.com'}/api/omnichannel/widget.js" data-tenant="1" async></script>`;

  return (
    <>
      <Header title="Channel Connections" subtitle="WhatsApp, Instagram, Messenger, Gmail, Outlook & Live Chat status" />
      <main className="p-4 sm:p-6 lg:p-7 space-y-6 w-full mx-auto text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {channels.map((ch) => {
            const ok = ch.status === 'operational' || ch.status === 'configured';
            return (
              <div key={ch.id} className="bg-white rounded-2xl border border-[#E7EAF1] p-5 space-y-3 shadow-2xs">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#172033]">{ch.name}</h3>
                    <p className="text-[11px] text-slate-500">{ch.provider}</p>
                  </div>
                  {ok ? <CheckCircle2 className="w-5 h-5 text-[#10B981]" /> : <AlertCircle className="w-5 h-5 text-[#F97316]" />}
                </div>
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${ok ? 'bg-emerald-50 text-[#10B981]' : 'bg-amber-50 text-amber-800'}`}>
                  {ch.status.replace(/_/g, ' ')}
                </span>
                {(ch.required_env || []).length > 0 && !ok && (
                  <p className="text-[10px] font-mono text-slate-500">Required: {ch.required_env.join(', ')}</p>
                )}
                <button onClick={() => verify(ch.id)} className="w-full py-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-bold flex items-center justify-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5" /> Test Connection
                </button>
              </div>
            );
          })}
        </div>

        <div className="bg-white rounded-2xl border border-[#E7EAF1] p-5 space-y-2.5">
          <h3 className="text-sm font-bold text-[#172033]">Website Live Chat Widget Snippet</h3>
          <p className="text-slate-500">Paste this embed snippet before <code>&lt;/body&gt;</code> on your website.</p>
          <div className="flex items-center gap-2 bg-[#F5F7FB] border border-[#E7EAF1] rounded-xl p-3 font-mono text-[11px]">
            <code className="flex-1 truncate">{widgetSnippet}</code>
            <button onClick={() => { navigator.clipboard?.writeText(widgetSnippet); showGlobalToast('Copied', 'Widget snippet copied', 'success'); }} className="px-3 py-1 rounded-lg bg-[#292052] text-white font-bold flex items-center gap-1">
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
        </div>
      </main>
    </>
  );
}
