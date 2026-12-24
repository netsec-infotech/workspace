'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  Edit2,
  Share2,
  ChevronDown,
  Mail,
  Phone,
  Globe,
  MapPin,
  Calendar,
  Send,
  Building2,
  User,
  Users,
  FolderGit2,
  Receipt,
  FileText,
  Download,
  MoreVertical,
  Check,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';

interface ClientDetailsViewProps {
  client?: any;
  onBack: () => void;
}

export default function ClientDetailsView({ client, onBack }: ClientDetailsViewProps) {
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Default data fallback for Apex Global Logistics matching screenshot exactly
  const companyName = client?.company || 'Apex Global Logistics';
  const status = client?.status || 'Active';
  const subtitle = 'Logistics & Supply Chain Solutions';
  const bio =
    'A leading logistics and supply chain solutions provider, offering end-to-end transportation, warehousing, and distribution services across global markets.';
  const email = client?.email || 'info@apexlogistics.com';
  const phone = client?.phone || '+1 555-0192';
  const website = 'www.apexlogistics.com';
  const location = client?.address || 'New York, NY, USA';
  const clientSince = '15 Mar 2022';

  const tags = ['Logistics', 'Transportation', 'Supply Chain', 'Enterprise'];

  const manager = {
    name: 'Rohan Mehta',
    role: 'Account Manager',
    avatar: '',
  };

  const primaryContact = {
    name: client?.name || 'John Carter',
    role: 'Operations Manager',
    email: client?.email ? `john.${client.email.split('@')[0]}@apexlogistics.com` : 'john.carter@apexlogistics.com',
    phone: client?.phone || '+1 555-0192',
    location: client?.address || 'New York, NY, USA',
    avatar: '',
  };

  const additionalContacts = [
    {
      name: 'Sarah Miller',
      role: 'Finance Head',
      email: 'sarah.miller@apexlogistics.com',
      avatar: '',
    },
    {
      name: 'James Wilson',
      role: 'Project Manager',
      email: 'james.wilson@apexlogistics.com',
      avatar: '',
    },
    {
      name: 'Emily Davis',
      role: 'Procurement Lead',
      email: 'emily.davis@apexlogistics.com',
      avatar: '',
    },
  ];

  const recentProjects = [
    {
      id: 'P1245',
      name: 'Website Development',
      status: 'In Progress',
      statusClass: 'bg-blue-50 text-blue-600 border border-blue-200/60',
      startDate: '30 Jun 2024',
      value: '₹1,20,000',
    },
    {
      id: 'P1189',
      name: 'Mobile App (GINNIE)',
      status: 'On Hold',
      statusClass: 'bg-amber-50 text-amber-600 border border-amber-200/60',
      startDate: '15 Jul 2024',
      value: '₹2,50,000',
    },
    {
      id: 'P1120',
      name: 'Server Infrastructure',
      status: 'Completed',
      statusClass: 'bg-emerald-50 text-emerald-600 border border-emerald-200/60',
      startDate: '12 Mar 2024',
      value: '₹85,000',
    },
  ];

  const recentInvoices = [
    {
      id: 'INV-0012',
      amount: '₹25,000',
      status: 'Paid',
      statusClass: 'bg-emerald-50 text-emerald-600 border border-emerald-200/60',
      date: '10 May 2024',
    },
    {
      id: 'INV-0011',
      amount: '₹18,500',
      status: 'Paid',
      statusClass: 'bg-emerald-50 text-emerald-600 border border-emerald-200/60',
      date: '28 Apr 2024',
    },
    {
      id: 'INV-0010',
      amount: '₹32,000',
      status: 'Pending',
      statusClass: 'bg-amber-50 text-amber-600 border border-amber-200/60',
      date: '15 Apr 2024',
    },
  ];

  const documents = [
    { name: 'Company Profile.pdf', size: '2.4 MB', date: '12 Apr 2024' },
    { name: 'GST Certificate.pdf', size: '1.1 MB', date: '10 Mar 2024' },
    { name: 'NDA Agreement.pdf', size: '3.2 MB', date: '15 Mar 2024' },
    { name: 'Service Contract.pdf', size: '2.8 MB', date: '01 Mar 2024' },
  ];

  return (
    <div className="space-y-6 pb-12 font-sans text-slate-800">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-xl flex items-center gap-3 text-sm animate-in fade-in slide-in-from-bottom-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Breadcrumb & Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Left: Back Button + Breadcrumbs */}
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="w-10 h-10 rounded-full bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-all shadow-2xs"
            title="Back to Clients"
          >
            <ArrowLeft className="w-4 h-4 text-blue-600" />
          </button>
          <div className="flex items-center gap-2 text-sm text-slate-500 font-medium">
            <button onClick={onBack} className="hover:text-blue-600 transition-colors">
              Clients
            </button>
            <span className="text-slate-400">›</span>
            <span className="text-slate-800 font-semibold">{companyName}</span>
          </div>
        </div>

        {/* Right Action Buttons */}
        <div className="flex items-center gap-3 flex-wrap relative">
          <button
            onClick={() => showToast('Edit Client dialog opened')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-blue-300 text-blue-600 hover:bg-blue-50/50 rounded-xl text-sm font-semibold transition-all shadow-2xs"
          >
            <Edit2 className="w-3.5 h-3.5" />
            Edit Client
          </button>

          <button
            onClick={() => showToast('Converted to Lead successfully')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-sm font-semibold transition-all shadow-2xs"
          >
            <Share2 className="w-3.5 h-3.5 text-slate-500" />
            Convert to Lead
          </button>

          <div className="relative">
            <button
              onClick={() => setActiveDropdown(activeDropdown === 'more' ? null : 'more')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-sm font-semibold transition-all shadow-2xs"
            >
              More
              <ChevronDown className="w-4 h-4 text-slate-400" />
            </button>

            {activeDropdown === 'more' && (
              <div className="absolute right-0 mt-1 w-44 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-20 animate-in fade-in zoom-in-95">
                <button
                  onClick={() => {
                    showToast('Exported client summary');
                    setActiveDropdown(null);
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Export Summary
                </button>
                <button
                  onClick={() => {
                    showToast('Client archived');
                    setActiveDropdown(null);
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  Archive Client
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* HERO / OVERVIEW CARD */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 lg:p-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Avatar & Main Info (Col 1-5) */}
          <div className="lg:col-span-5 flex items-start gap-5">
            <div className="relative shrink-0">
              <div className="w-24 h-24 rounded-2xl bg-blue-50 text-blue-600 font-black text-4xl flex items-center justify-center shadow-inner">
                {companyName.charAt(0)}
              </div>
              <span className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-500 border-2 border-white rounded-full"></span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">{companyName}</h1>
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200/60">
                  {status}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">{subtitle}</p>
              <p className="text-xs text-slate-500 leading-relaxed pr-2">{bio}</p>

              {/* Tag Pills */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-3 py-1 bg-blue-50/80 text-blue-600 rounded-lg text-xs font-medium border border-blue-100/50"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Contact Info (Col 6-8) */}
          <div className="lg:col-span-4 space-y-2.5 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-6">
            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <a href={`mailto:${email}`} className="hover:text-blue-600 transition-colors">
                {email}
              </a>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <Phone className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{phone}</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <Globe className="w-4 h-4 text-slate-400 shrink-0" />
              <a href={`https://${website}`} target="_blank" rel="noreferrer" className="hover:text-blue-600 transition-colors">
                {website}
              </a>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{location}</span>
            </div>
            <div className="flex items-start gap-2.5 text-xs text-slate-600 pt-1">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] text-slate-400 font-normal">Client Since</p>
                <p className="font-semibold text-slate-700">{clientSince}</p>
              </div>
            </div>
          </div>

          {/* Relationship Manager Box (Col 9-12) */}
          <div className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-6 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Relationship Manager</p>
              <div className="flex items-center gap-3">
                <img
                  src={manager.avatar}
                  alt={manager.name}
                  className="w-11 h-11 rounded-full object-cover border border-slate-200"
                />
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{manager.name}</h4>
                  <p className="text-xs text-slate-500">{manager.role}</p>
                </div>
              </div>
            </div>

            <button
              onClick={() => showToast(`Message composer opened for ${manager.name}`)}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-blue-300 text-blue-600 hover:bg-blue-50/50 rounded-xl text-xs font-semibold transition-all shadow-2xs"
            >
              <Send className="w-3.5 h-3.5" />
              Send Message
            </button>
          </div>
        </div>
      </div>

      {/* MIDDLE SECTION: 2 COLUMNS (Left: Client Information | Right: Primary Contact & Additional Contacts) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Client Information (Span 7) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Client Information</h3>
            </div>
            <button
              onClick={() => showToast('Editing client general information')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100/70 rounded-lg transition-colors"
            >
              <Edit2 className="w-3 h-3" />
              Edit
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-xs">
            <div>
              <p className="text-slate-400 font-medium mb-1">Company Name</p>
              <p className="font-semibold text-slate-800">{companyName}</p>
            </div>
            <div>
              <p className="text-slate-400 font-medium mb-1">Business Type</p>
              <p className="font-semibold text-slate-800">Private Limited</p>
            </div>
            <div>
              <p className="text-slate-400 font-medium mb-1">GST Number</p>
              <p className="font-semibold text-slate-800">27AAHCA1234F1Z5</p>
            </div>
            <div>
              <p className="text-slate-400 font-medium mb-1">Industry</p>
              <p className="font-semibold text-slate-800">Logistics & Supply Chain</p>
            </div>
            <div>
              <p className="text-slate-400 font-medium mb-1">Website</p>
              <a href={`https://${website}`} target="_blank" rel="noreferrer" className="font-semibold text-blue-600 hover:underline">
                {website}
              </a>
            </div>
            <div>
              <p className="text-slate-400 font-medium mb-1">Established</p>
              <p className="font-semibold text-slate-800">2018</p>
            </div>
            <div>
              <p className="text-slate-400 font-medium mb-1">Company Size</p>
              <p className="font-semibold text-slate-800">201 - 500 Employees</p>
            </div>
            <div>
              <p className="text-slate-400 font-medium mb-1">Annual Revenue</p>
              <p className="font-semibold text-slate-800">₹25 - 50 Crore</p>
            </div>
          </div>

          {/* Tags */}
          <div className="pt-2">
            <p className="text-xs text-slate-400 font-medium mb-2">Tags</p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 bg-blue-50 text-blue-600 rounded-md text-xs font-medium">Enterprise</span>
              <span className="px-3 py-1 bg-blue-50 text-blue-600 rounded-md text-xs font-medium">Logistics</span>
              <span className="px-3 py-1 bg-blue-50 text-blue-600 rounded-md text-xs font-medium">US Client</span>
            </div>
          </div>

          {/* About Company */}
          <div className="pt-2">
            <p className="text-xs text-slate-400 font-medium mb-1.5">About Company</p>
            <p className="text-xs text-slate-600 leading-relaxed">{bio}</p>
          </div>
        </div>

        {/* RIGHT COLUMN: Primary Contact + Additional Contacts (Span 5) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Primary Contact Card */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <User className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Primary Contact</h3>
              </div>
              <button
                onClick={() => showToast('Editing primary contact')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100/70 rounded-lg transition-colors"
              >
                <Edit2 className="w-3 h-3" />
                Edit
              </button>
            </div>

            <div className="flex items-start gap-4">
              <img
                src={primaryContact.avatar}
                alt={primaryContact.name}
                className="w-14 h-14 rounded-full object-cover border border-slate-200 shrink-0"
              />
              <div className="space-y-1.5 flex-1">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{primaryContact.name}</h4>
                  <p className="text-xs text-slate-500 font-medium">{primaryContact.role}</p>
                </div>

                <div className="space-y-1 pt-1 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <a href={`mailto:${primaryContact.email}`} className="text-blue-600 hover:underline">
                      {primaryContact.email}
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{primaryContact.phone}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{primaryContact.location}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Additional Contacts Card */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  Additional Contacts <span className="text-xs text-slate-400 font-normal">({additionalContacts.length})</span>
                </h3>
              </div>
              <button
                onClick={() => showToast('Viewing all contacts')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
              >
                View All
              </button>
            </div>

            <div className="space-y-3.5">
              {additionalContacts.map((c) => (
                <div key={c.name} className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <img
                      src={c.avatar}
                      alt={c.name}
                      className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                    <div>
                      <p className="font-bold text-slate-900">{c.name}</p>
                      <p className="text-[11px] text-slate-400">{c.role}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-500 hover:text-blue-600 transition-colors">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate max-w-[180px] text-[11px]">{c.email}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* LOWER SECTION: 3 CARDS (Recent Projects | Recent Invoices | Documents) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Recent Projects Card */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <FolderGit2 className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Recent Projects</h3>
            </div>
            <button
              onClick={() => showToast('Opening all projects')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              View All
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] text-slate-400 font-semibold border-b border-slate-100">
                <tr>
                  <th className="pb-2.5 font-semibold">#</th>
                  <th className="pb-2.5 font-semibold">Project Name</th>
                  <th className="pb-2.5 font-semibold">Status</th>
                  <th className="pb-2.5 font-semibold">Start Date</th>
                  <th className="pb-2.5 font-semibold text-right">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {recentProjects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 text-slate-400 font-mono text-[11px]">{p.id}</td>
                    <td className="py-3 font-semibold text-slate-800 pr-2">{p.name}</td>
                    <td className="py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${p.statusClass}`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 text-slate-500 text-[11px]">{p.startDate}</td>
                    <td className="py-3 font-bold text-slate-900 text-right">{p.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Invoices Card */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Receipt className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Recent Invoices</h3>
            </div>
            <button
              onClick={() => showToast('Opening all invoices')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              View All
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] text-slate-400 font-semibold border-b border-slate-100">
                <tr>
                  <th className="pb-2.5 font-semibold">#</th>
                  <th className="pb-2.5 font-semibold">Amount</th>
                  <th className="pb-2.5 font-semibold">Status</th>
                  <th className="pb-2.5 font-semibold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {recentInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 text-slate-400 font-mono text-[11px]">{inv.id}</td>
                    <td className="py-3 font-bold text-slate-900">{inv.amount}</td>
                    <td className="py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${inv.statusClass}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3 text-slate-500 text-[11px] text-right">{inv.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Documents Card */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Documents</h3>
            </div>
            <button
              onClick={() => showToast('Opening documents repository')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              View All
            </button>
          </div>

          <div className="space-y-3">
            {documents.map((doc) => (
              <div
                key={doc.name}
                className="flex items-center justify-between p-2.5 hover:bg-slate-50/80 rounded-xl transition-all border border-transparent hover:border-slate-100 group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center font-bold text-[10px] shrink-0 border border-rose-100">
                    PDF
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                      {doc.name}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {doc.size} • {doc.date}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => showToast(`Downloading ${doc.name}`)}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/60 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
                  title="Download Document"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* BOTTOM SECTION: Notes Card */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Notes</h3>
          </div>
          <button
            onClick={() => showToast('Viewing all notes')}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
          >
            View All
          </button>
        </div>

        <div className="flex items-start justify-between gap-4 pt-1">
          <div className="flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
              RM
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <h4 className="text-xs font-bold text-slate-900">Rohan Mehta</h4>
                <span className="text-[11px] text-slate-400">12 May 2024, 10:30 AM</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Client is interested in long-term partnership. Follow up next week with detailed proposal for Phase 2.
              </p>
            </div>
          </div>

          <button
            onClick={() => showToast('Note options')}
            className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors shrink-0"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
