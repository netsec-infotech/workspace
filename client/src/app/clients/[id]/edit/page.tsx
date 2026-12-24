'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import { ArrowLeft, Save, Building2 } from 'lucide-react';
import { apiJson } from '@/lib/api';

export default function EditClientPage() {
  const params = useParams();
  const router = useRouter();
  const clientId = String(params?.id || '');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    address: '',
    gstin: '',
    pan: '',
    status: 'Active',
    projects_count: 1,
  });

  useEffect(() => {
    if (!clientId) return;
    apiJson(`/api/clients`)
      .then((list: any[]) => {
        const found = Array.isArray(list) ? list.find((c) => String(c.id) === clientId) : null;
        if (found) {
          setForm({
            name: found.name || '',
            company: found.company || '',
            email: found.email || '',
            phone: found.phone || '',
            address: found.address || '',
            gstin: found.gstin || '',
            pan: found.pan || '',
            status: found.status || 'Active',
            projects_count: Number(found.projects_count || 1),
          });
        }
      })
      .catch(() => showGlobalToast('Error', 'Failed to load client details', 'error'))
      .finally(() => setLoading(false));
  }, [clientId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiJson(`/api/clients/${clientId}`, {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      showGlobalToast('Client Updated', `"${form.company}" saved successfully`, 'success');
      router.push('/clients');
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to update client', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Header title="Edit Client" subtitle="Full client profile & billing details" />

      <main className="p-4 sm:p-6 lg:p-8 w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/clients" className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-[#101526]">Edit Client Account</h1>
              <p className="text-xs text-slate-500">Update contact, tax, and organization details in PostgreSQL.</p>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-400">Loading client record...</div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 space-y-6 shadow-2xs">
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
              <div className="w-9 h-9 rounded-xl bg-[#2E1A47] text-white flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#101526]">{form.company || 'Client Profile'}</h2>
                <p className="text-[11px] text-slate-400">Client ID #{clientId}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Company Name *</label>
                <input required value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Primary Contact Name *</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Business Email *</label>
                <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">GSTIN</label>
                <input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} placeholder="24ABCDE1234F1Z5" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono focus:bg-white focus:border-[#7157DB] focus:outline-none" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">PAN</label>
                <input value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} placeholder="ABCDE1234F" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono focus:bg-white focus:border-[#7157DB] focus:outline-none" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Account Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white">
                  <option value="Active">Active</option>
                  <option value="Pending">Pending</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Projects Count</label>
                <input type="number" min="0" value={form.projects_count} onChange={(e) => setForm({ ...form, projects_count: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Address</label>
              <textarea rows={3} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <Link href="/clients" className="px-5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                Cancel
              </Link>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white text-xs font-bold shadow-xs disabled:opacity-50">
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </main>
    </>
  );
}
