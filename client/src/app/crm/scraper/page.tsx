'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import NexusKpiCard from '@/components/NexusKpiCard';
import { Sparkles, Globe, Play, Download, RefreshCw, ShieldCheck, CheckCircle2, Database } from 'lucide-react';
import { apiJson } from '@/lib/api';

export default function CrmScraperPage() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [running, setRunning] = useState(false);
  const [importingId, setImportingId] = useState<number | null>(null);

  const [form, setForm] = useState({
    job_name: '',
    industry: 'Cybersecurity',
    country: 'India',
    city: 'Mumbai',
    keywords: 'managed IT, firewall, SOC, cybersecurity',
    target_urls: '',
  });

  const loadJobs = useCallback(async () => {
    try {
      const data = await apiJson('/api/crm/scraper/jobs');
      setJobs(Array.isArray(data) ? data : []);
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to load scraper jobs', 'error');
    }
  }, []);

  useEffect(() => { loadJobs(); }, [loadJobs]);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const job = await apiJson('/api/crm/scraper/run', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      showGlobalToast('Scraper Finished', `Found ${job.leads_found} enriched company lead(s)`, 'success');
      setForm({ ...form, job_name: '', target_urls: '' });
      loadJobs();
    } catch (err: any) {
      showGlobalToast('Scraper Error', err.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleImport = async (jobId: number) => {
    setImportingId(jobId);
    try {
      const res = await apiJson(`/api/crm/scraper/jobs/${jobId}/import`, { method: 'POST', body: JSON.stringify({}) });
      showGlobalToast('Imported to CRM', `Imported ${res.imported} lead(s), skipped ${res.skipped} duplicate/suppressed`, 'success');
      loadJobs();
    } catch (err: any) {
      showGlobalToast('Error', err.message, 'error');
    } finally {
      setImportingId(null);
    }
  };

  const totalFound = jobs.reduce((a, b) => a + Number(b.leads_found || 0), 0);
  const totalImported = jobs.reduce((a, b) => a + Number(b.leads_imported || 0), 0);

  return (
    <>
      <Header title="AI Lead Scraper" subtitle="Compliant public website enrichment & CRM sync engine" />
      <main className="p-4 sm:p-6 lg:p-7 space-y-5 w-full mx-auto">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#101526] tracking-tight">AI Lead Scraper &amp; Enrichment Engine</h1>
            <p className="text-xs text-slate-500 mt-0.5">Extracts public company metadata, contact emails &amp; phone hints from provided domains with automatic lead scoring and suppression checks.</p>
          </div>
          <button onClick={loadJobs} className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50"><RefreshCw className="w-4 h-4 text-slate-600" /></button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <NexusKpiCard label="Scraper Jobs" value={jobs.length} subtitle="Total runs logged" icon={Sparkles} variant="plum" badgeLabel="Table" />
          <NexusKpiCard label="Leads Discovered" value={totalFound} subtitle="Public enrichment" icon={Globe} variant="blue" badgeLabel="Table" />
          <NexusKpiCard label="Imported to CRM" value={totalImported} subtitle="Deduplicated sync" icon={CheckCircle2} variant="emerald" badgeLabel="Table" href="/crm/leads" />
          <NexusKpiCard label="Compliance Mode" value="ON" subtitle="No CAPTCHA bypass" icon={ShieldCheck} variant="orange" badgeLabel="Table" />
        </div>

        <form onSubmit={handleRun} className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4 text-xs">
          <h3 className="text-sm font-bold text-[#101526] flex items-center gap-2"><Sparkles className="w-4 h-4 text-[#7157DB]" /> Launch New Lead Discovery &amp; Enrichment Job</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input value={form.job_name} onChange={(e) => setForm({ ...form, job_name: e.target.value })} placeholder="Job Name (optional)" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            <input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} placeholder="Industry (e.g. Healthcare)" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City (e.g. Vadodara)" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
            <input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} placeholder="Country" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          </div>
          <input value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} placeholder="Target service keywords (e.g., firewall, SOC, cloud migration, managed IT)" className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Public Company Domains / URLs to Enrich (one per line, max 15)</label>
            <textarea rows={4} value={form.target_urls} onChange={(e) => setForm({ ...form, target_urls: e.target.value })} placeholder={"https://examplecompany.com\nacmecorp.in"} className="w-full font-mono px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="text-[11px] text-slate-400">Respects platform terms, timeouts, and suppression lists. Never bypasses authentication or CAPTCHAs.</span>
            <button type="submit" disabled={running} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white font-bold disabled:opacity-50">
              <Play className="w-3.5 h-3.5 text-[#36C8AE]" /> {running ? 'Scanning...' : 'Run AI Scraper'}
            </button>
          </div>
        </form>

        {/* Job History */}
        <div className="space-y-4">
          {jobs.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">No scraper jobs run yet. Enter public company domains above and click Run AI Scraper.</div>
          ) : jobs.map((job) => (
            <div key={job.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-[#101526]">{job.job_name}</h4>
                  <p className="text-[11px] text-slate-500">{job.industry} · {job.city || job.country} · Found {job.leads_found} · Imported {job.leads_imported} · {new Date(job.created_at).toLocaleString()}</p>
                </div>
                {(job.results || []).length > 0 && (
                  <button
                    onClick={() => handleImport(job.id)}
                    disabled={importingId === job.id}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white font-bold disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" /> {importingId === job.id ? 'Importing...' : 'Sync Results to CRM'}
                  </button>
                )}
              </div>
              {(job.results || []).length > 0 && (
                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase text-slate-500">
                      <tr><th className="py-2 px-3">Company</th><th className="py-2 px-3">Website</th><th className="py-2 px-3">Public Email</th><th className="py-2 px-3">Phone</th><th className="py-2 px-3">Score</th><th className="py-2 px-3">Provenance</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {job.results.map((r: any, idx: number) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-bold text-[#101526]">{r.company_name}</td>
                          <td className="py-2 px-3 text-[#2563EB] truncate max-w-[180px]">{r.website}</td>
                          <td className="py-2 px-3 text-slate-600">{r.business_email || '—'}</td>
                          <td className="py-2 px-3 text-slate-600">{r.business_phone || '—'}</td>
                          <td className="py-2 px-3 font-bold text-[#7157DB]">{r.lead_score}</td>
                          <td className="py-2 px-3 text-slate-400">{r.provenance}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
