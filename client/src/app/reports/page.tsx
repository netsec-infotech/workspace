'use client';

import React, { useEffect, useState } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import { Download, Plus, FileText } from 'lucide-react';
import { apiFetch, downloadWithAuth } from '@/lib/api';

export default function ReportsPage() {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Financial');
  const [format, setFormat] = useState('PDF');
  const [creating, setCreating] = useState(false);

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/reports');
      if (res.ok) {
        const data = await res.json();
        setReports(Array.isArray(data) ? data : []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      const res = await apiFetch('/api/reports/generate', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), category, format }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to generate report');
      showGlobalToast('Report Ready', `${data.title} is ready for download`, 'success');
      setTitle('');
      await loadReports();
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Could not generate report', 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <Header
        title="Reports & Compliance Exports"
        subtitle="Live server-side PDF, CSV, and XLSX exports from PostgreSQL"
      />
      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] w-full mx-auto">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Instant Live Financial Exports</h3>
            <p className="text-xs text-slate-500">Generated directly from live invoices, payments, and expenses tables.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadWithAuth('/api/reports/finance/export?format=pdf', 'netsec_finance_report.pdf')}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export PDF
            </button>
            <button
              type="button"
              onClick={() => downloadWithAuth('/api/reports/finance/export?format=xlsx', 'netsec_finance_report.xlsx')}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export XLSX
            </button>
            <button
              type="button"
              onClick={() => downloadWithAuth('/api/reports/finance/export?format=csv', 'netsec_finance_report.csv')}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        <form onSubmit={handleGenerateReport} className="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Report title (e.g. Q4 Revenue Summary)"
            className="md:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white">
            <option value="Financial">Financial</option>
            <option value="Security Audit">Security Audit</option>
            <option value="Compliance">Compliance</option>
            <option value="Operations">Operations</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {creating ? 'Generating...' : 'Save Report'}
          </button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="px-6 py-3.5">Report Title</th>
                  <th className="px-6 py-3.5">Category</th>
                  <th className="px-6 py-3.5">Generated By</th>
                  <th className="px-6 py-3.5">Format</th>
                  <th className="px-6 py-3.5">Data Size</th>
                  <th className="px-6 py-3.5 text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={6} className="px-6 py-8 text-center text-slate-400">Loading reports...</td></tr>
                ) : reports.length === 0 ? (
                  <tr><td colSpan={6} className="px-6 py-8 text-center text-slate-400">No reports generated yet.</td></tr>
                ) : (
                  reports.map((rep) => (
                    <tr key={rep.id} className="hover:bg-slate-50/60">
                      <td className="px-6 py-3.5 font-semibold text-slate-900 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-blue-600" />
                        {rep.title}
                      </td>
                      <td className="px-6 py-3.5 text-slate-600">{rep.category}</td>
                      <td className="px-6 py-3.5 text-slate-600">{rep.generated_by}</td>
                      <td className="px-6 py-3.5 text-slate-600">{rep.format}</td>
                      <td className="px-6 py-3.5 text-slate-600">{rep.file_size}</td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => downloadWithAuth(`/api/reports/${rep.id}/download`, `${rep.title}.pdf`)}
                          className="p-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-600"
                          title="Download Report"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </>
  );
}
