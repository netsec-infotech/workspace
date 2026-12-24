'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import { ArrowLeft, Save, Target } from 'lucide-react';
import { apiJson } from '@/lib/api';

export default function NewLeadPage() {
  const router = useRouter();
  const [stages, setStages] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    company_name: '',
    contact_person: '',
    business_email: '',
    business_phone: '',
    website: '',
    country: 'India',
    city: '',
    industry: 'Cybersecurity',
    company_size: '50-250',
    lead_source: 'Website Inbound',
    owner_name: '',
    stage: 'NEW',
    deal_value: '250000',
    follow_up_date: '',
    consent_status: 'Legitimate Interest',
    service_requirements: '',
    notes: '',
  });

  useEffect(() => {
    apiJson('/api/crm/meta').then((m) => setStages(m?.stages || [])).catch(() => {});
    apiJson('/api/team').then((t) => setMembers(Array.isArray(t) ? t : [])).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await apiJson('/api/crm/leads', {
        method: 'POST',
        body: JSON.stringify({ ...form, deal_value: Number(form.deal_value || 0) }),
      });
      showGlobalToast('Lead Created', `${created.lead_code} added to CRM pipeline`, 'success');
      router.push(`/crm/leads/${created.id}`);
    } catch (err: any) {
      showGlobalToast('Error', err.message || 'Failed to create lead', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Header title="Add New Lead" subtitle="Full prospect intake & qualification form" />
      <main className="p-4 sm:p-6 lg:p-8 w-full mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <Link href="/crm/leads" className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-[#101526]">Create New Sales Lead</h1>
            <p className="text-xs text-slate-500">Lead score is calculated automatically upon creation and checked against the suppression list.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 space-y-6 shadow-2xs text-xs">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-[#2E1A47] text-white flex items-center justify-center"><Target className="w-4 h-4" /></div>
            <div>
              <h2 className="text-sm font-bold text-[#101526]">Company &amp; Contact Information</h2>
              <p className="text-[11px] text-slate-400">Fields marked * are required</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div><label className="block font-semibold text-slate-700 mb-1">Company Name *</label><input required value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} placeholder="Acme CyberTech Pvt Ltd" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" /></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Contact Person</label><input value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} placeholder="Full name" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" /></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Business Email</label><input type="email" value={form.business_email} onChange={(e) => setForm({ ...form, business_email: e.target.value })} placeholder="name@company.com" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" /></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Business Phone</label><input value={form.business_phone} onChange={(e) => setForm({ ...form, business_phone: e.target.value })} placeholder="+91 98..." className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" /></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Website</label><input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://company.com" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" /></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Industry</label><select value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"><option>Cybersecurity</option><option>Banking &amp; FinTech</option><option>Healthcare</option><option>Hospitality</option><option>Manufacturing</option><option>SaaS &amp; E-Commerce</option><option>Logistics</option><option>Education</option><option>General Enterprise</option></select></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Company Size</label><select value={form.company_size} onChange={(e) => setForm({ ...form, company_size: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"><option>1-25</option><option>25-50</option><option>50-250</option><option>250-500</option><option>500-1000</option><option>1000+</option></select></div>
            <div><label className="block font-semibold text-slate-700 mb-1">City</label><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Mumbai / Vadodara" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50" /></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Country</label><input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50" /></div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
            <div><label className="block font-semibold text-slate-700 mb-1">Pipeline Stage</label><select value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50">{(stages.length ? stages : [{ stage_key: 'NEW', label: 'New' }]).map((s) => <option key={s.stage_key} value={s.stage_key}>{s.label}</option>)}</select></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Estimated Deal Value (INR)</label><input type="number" min="0" value={form.deal_value} onChange={(e) => setForm({ ...form, deal_value: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50" /></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Lead Source</label><select value={form.lead_source} onChange={(e) => setForm({ ...form, lead_source: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"><option>Website Inbound</option><option>Referral</option><option>LinkedIn Outreach</option><option>Google Places Research</option><option>AI Web Scraper</option><option>Partner Lead</option><option>Cold Email</option><option>WhatsApp</option></select></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Next Follow-Up Date</label><input type="date" value={form.follow_up_date} onChange={(e) => setForm({ ...form, follow_up_date: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50" /></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Lead Owner</label><select value={form.owner_name} onChange={(e) => setForm({ ...form, owner_name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"><option value="">Assign to me</option>{members.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}</select></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Consent / Lawful Basis</label><select value={form.consent_status} onChange={(e) => setForm({ ...form, consent_status: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"><option>Legitimate Interest</option><option>Explicit Consent</option><option>Pending Verification</option><option>Inbound Request</option></select></div>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-100">
            <div><label className="block font-semibold text-slate-700 mb-1">Service Requirements</label><textarea rows={3} value={form.service_requirements} onChange={(e) => setForm({ ...form, service_requirements: e.target.value })} placeholder="e.g., 24x7 SOC monitoring, FortiGate firewall deployment, ISO 27001 readiness..." className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" /></div>
            <div><label className="block font-semibold text-slate-700 mb-1">Internal Notes</label><textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Qualification notes, budget context, competitor intel..." className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#7157DB] focus:outline-none" /></div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <Link href="/crm/leads" className="px-5 py-2.5 rounded-xl border border-slate-200 font-semibold text-slate-600 hover:bg-slate-50">Cancel</Link>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2E1A47] hover:bg-[#3f2561] text-white font-bold shadow-xs disabled:opacity-50">
              <Save className="w-4 h-4" /> {saving ? 'Saving Lead...' : 'Create Lead & Open Workspace'}
            </button>
          </div>
        </form>
      </main>
    </>
  );
}
