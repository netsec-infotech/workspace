'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import NexusKpiCard from '@/components/NexusKpiCard';
import { FileText, IndianRupee, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { apiJson } from '@/lib/api';

export default function CrmQuotationsPage() {
  const [quotes, setQuotes] = useState<any[]>([]);
  const [company, setCompany] = useState('');
  const [contact, setContact] = useState('');
  const [itemDesc, setItemDesc] = useState('Managed Cybersecurity & SOC Monitoring');
  const [qty, setQty] = useState('1');
  const [unitPrice, setUnitPrice] = useState('150000');
  const [taxRate, setTaxRate] = useState('18');

  const loadAll = useCallback(async () => {
    const data = await apiJson('/api/crm/r2/quotations').catch(() => []);
    setQuotes(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiJson('/api/crm/r2/quotations', {
      method: 'POST',
      body: JSON.stringify({
        company_name: company,
        contact_name: contact,
        tax_rate: Number(taxRate),
        items: [{ description: itemDesc, qty: Number(qty), unit_price: Number(unitPrice) }],
      }),
    });
    setCompany('');
    setContact('');
    showGlobalToast('Quotation Created', 'Saved with decimal-safe totals', 'success');
    loadAll();
  };

  const totalValue = quotes.reduce((a, b) => a + Number(b.total_amount || 0), 0);
  const accepted = quotes.filter((q) => q.status === 'Accepted').length;

  return (
    <>
      <Header title="CRM Quotations & Proposals" subtitle="Decimal-safe line-item quotes linked to CRM deals" />
      <main className="p-4 sm:p-6 lg:p-7 space-y-5 w-full mx-auto text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <NexusKpiCard label="Total Quotes" value={quotes.length} subtitle="All proposals" icon={FileText} variant="plum" badgeLabel="Table" />
          <NexusKpiCard label="Accepted" value={accepted} subtitle="Approved deals" icon={CheckCircle2} variant="emerald" badgeLabel="Table" />
          <NexusKpiCard label="Quoted Value" value={`₹${(totalValue / 100000).toFixed(1)}L`} subtitle="Including tax" icon={IndianRupee} variant="orange" badgeLabel="Table" />
        </div>

        <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-200/80 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input required value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company name *" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Contact person" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <input required value={itemDesc} onChange={(e) => setItemDesc(e.target.value)} placeholder="Service / line item" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <input type="number" min="0" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="Unit price" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#2E1A47] text-white font-bold flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" /> Create Quote</button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
              <tr><th className="py-3 px-4">Quote #</th><th className="py-3 px-3">Company</th><th className="py-3 px-3">Subtotal</th><th className="py-3 px-3">Tax</th><th className="py-3 px-3">Total</th><th className="py-3 px-3">Status</th><th className="py-3 px-3 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {quotes.length === 0 ? <tr><td colSpan={7} className="py-10 text-center text-slate-400">No quotations created yet.</td></tr> : quotes.map((q) => (
                <tr key={q.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono font-bold text-[#101526]">{q.quote_no}</td>
                  <td className="py-3 px-3 font-semibold text-slate-800">{q.company_name}</td>
                  <td className="py-3 px-3">₹{Number(q.subtotal).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3">₹{Number(q.tax_amount).toLocaleString('en-IN')} ({q.tax_rate}%)</td>
                  <td className="py-3 px-3 font-bold text-[#2E1A47]">₹{Number(q.total_amount).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3">
                    <select value={q.status} onChange={async (e) => { await apiJson(`/api/crm/r2/quotations/${q.id}`, { method: 'PUT', body: JSON.stringify({ status: e.target.value }) }); loadAll(); }} className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold">
                      {['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired'].map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="py-3 px-3 text-right"><button onClick={async () => { await apiJson(`/api/crm/r2/quotations/${q.id}`, { method: 'DELETE' }); loadAll(); }} className="text-slate-400 hover:text-[#DC2626]"><Trash2 className="w-3.5 h-3.5" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </>
  );
}
