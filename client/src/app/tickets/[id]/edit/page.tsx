'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import {
  ArrowLeft,
  Mail,
  User,
  Building2,
  Calendar,
  Clock,
  Lock,
  UploadCloud,
  FileText,
  Save,
  Camera,
  ChevronDown,
  Check,
  ShieldAlert,
  LifeBuoy,
  CreditCard,
  Briefcase,
  MapPin,
} from 'lucide-react';

interface EditTicketPageProps {
  params: {
    id: string;
  };
}

export default function EditTicketPage({ params }: EditTicketPageProps) {
  const router = useRouter();
  const ticketId = params.id;

  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 1. Basic Information
  const [title, setTitle] = useState('Ingress Gateway SSL handshake error');
  const [ticketNo, setTicketNo] = useState('#TCK-1021');
  const [clientName, setClientName] = useState('Quantum FinTech Labs');
  const [category, setCategory] = useState('Cyber Security');
  const [priority, setPriority] = useState('High');
  const [serviceScope, setServiceScope] = useState('Penetration Testing & Firewall');

  // 2. Work Information / Assignment
  const [assignedTo, setAssignedTo] = useState('Himanshu Chavda');
  const [reportingManager, setReportingManager] = useState('Rahul Patel');
  const [employmentType, setEmploymentType] = useState('Full Time');
  const [location, setLocation] = useState('Vadodara, Gujarat');
  const [dueDate, setDueDate] = useState('08 Oct 2026');
  const [workEmail, setWorkEmail] = useState('himanshu.pm@netsecinfotech.com');

  // 3. Access & Status
  const [status, setStatus] = useState('In Progress');
  const [accessLevel, setAccessLevel] = useState('Admin');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([
    'Tickets',
    'Dashboard',
    'Security Alerts',
  ]);

  // 4. Assigned Specialist Photo & Notes
  const [photoPreview, setPhotoPreview] = useState<string | null>(
    ''
  );
  const [notes, setNotes] = useState(
    'Production SSL handshake failures identified on reverse proxy edge. Certificate rotation scheduled with client DevOps lead.'
  );

  const permissionsList = [
    'Dashboard',
    'Projects',
    'Clients',
    'Quotations',
    'Invoices',
    'Payment Records',
    'Tickets',
    'Reports',
    'Team',
    'Calendar',
    'Files',
    'Settings',
  ];

  // Fetch ticket details
  useEffect(() => {
    const fetchTicket = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/tickets/${ticketId}`);
        if (res.ok) {
          const data = await res.json();
          if (data) {
            if (data.title) setTitle(data.title);
            if (data.ticket_no) setTicketNo(data.ticket_no);
            if (data.client_name) setClientName(data.client_name);
            if (data.category) setCategory(data.category);
            if (data.priority) setPriority(data.priority);
            if (data.assigned_to) setAssignedTo(data.assigned_to);
            if (data.status) setStatus(data.status);
            if (data.description) setNotes(data.description);
          }
        }
      } catch (err) {
        console.error('Error fetching ticket:', err);
      } finally {
        setLoading(false);
      }
    };

    if (ticketId) {
      fetchTicket();
    }
  }, [ticketId]);

  const handleTogglePermission = (moduleName: string) => {
    setSelectedPermissions((prev) =>
      prev.includes(moduleName)
        ? prev.filter((p) => p !== moduleName)
        : [...prev, moduleName]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      alert('Please enter ticket subject/title');
      return;
    }
    if (!clientName.trim()) {
      alert('Please enter client name');
      return;
    }

    try {
      setIsSubmitting(true);

      const payload = {
        title,
        client_name: clientName,
        priority,
        category,
        assigned_to: assignedTo,
        status,
        description: notes,
      };

      const res = await fetch(`/api/tickets/${ticketId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        router.push('/tickets');
      } else {
        alert('Failed to update ticket. Please try again.');
      }
    } catch (err) {
      console.error('Error updating ticket:', err);
      alert('Network error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <>
        <Header showSubheader={false} />
        <div className="flex-1 flex items-center justify-center min-h-[500px]">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent"></div>
        </div>
      </>
    );
  }

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-6 md:p-8 space-y-6 max-w-[1700px] w-full mx-auto">
        {/* Top Header & Breadcrumbs matching Edit style */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/tickets"
              className="w-10 h-10 flex items-center justify-center rounded-2xl border border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back to Tickets"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Edit Ticket
              </h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Update incident details, priority, assignee and resolution status.
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 self-start sm:self-center">
            <Link href="/" className="hover:text-blue-600 transition-colors">
              Home
            </Link>
            <span>&gt;</span>
            <Link href="/tickets" className="hover:text-blue-600 transition-colors">
              Tickets
            </Link>
            <span>&gt;</span>
            <span className="text-slate-900 font-semibold">Edit Ticket</span>
          </div>
        </div>

        {/* 2-Column Form Layout matching the uploaded design */}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* ================= LEFT COLUMN (8 COLS) ================= */}
          <div className="lg:col-span-8 space-y-6">
            {/* 1. BASIC INFORMATION */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  1
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Ticket Information</h3>
                  <p className="text-xs text-slate-400">
                    Update incident title, client, and classification.
                  </p>
                </div>
              </div>

              {/* Grid 2 cols */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6">
                {/* Ticket Subject / Title */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Ticket Subject <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <LifeBuoy className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. SSL Handshake Timeout"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Client Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Client Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      placeholder="Quantum FinTech Labs"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Ticket Number */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Ticket ID / Reference <span className="text-slate-400 font-normal">(Auto)</span>
                  </label>
                  <div className="relative">
                    <CreditCard className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      disabled
                      value={ticketNo}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200/90 rounded-xl text-xs text-slate-600 font-mono shadow-2xs cursor-not-allowed"
                    />
                  </div>
                </div>

                {/* Category */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Category <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <ShieldAlert className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="Cyber Security">Cyber Security</option>
                      <option value="Network">Network</option>
                      <option value="Web Development">Web Development</option>
                      <option value="Cloud">Cloud</option>
                      <option value="IT Support">IT Support</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Priority */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Priority <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="Urgent">Urgent (1h SLA)</option>
                      <option value="High">High (4h SLA)</option>
                      <option value="Medium">Medium (12h SLA)</option>
                      <option value="Low">Low (24h SLA)</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Service Scope */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Associated Service
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="e.g. Incident Response Desk"
                      value={serviceScope}
                      onChange={(e) => setServiceScope(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 2. WORK INFORMATION & ASSIGNMENT */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  2
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Assignment &amp; Scheduling</h3>
                  <p className="text-xs text-slate-400">
                    Assign responsible security specialist and delivery deadline.
                  </p>
                </div>
              </div>

              {/* Grid 2 cols */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6">
                {/* Assigned To */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Assigned Specialist <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={assignedTo}
                      onChange={(e) => setAssignedTo(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer font-medium"
                    >
                      <option value="Himanshu Chavda">Himanshu Chavda (Admin)</option>
                      <option value="Priya Patel">Priya Patel (Security Lead)</option>
                      <option value="Rahul Patel">Rahul Patel (Project Manager)</option>
                      <option value="Meet Dave">Meet Dave (DevOps)</option>
                      <option value="Amit Joshi">Amit Joshi (SecOps)</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Reporting Manager */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Escalation Manager
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={reportingManager}
                      onChange={(e) => setReportingManager(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="Rahul Patel">Rahul Patel</option>
                      <option value="Himanshu Chavda">Himanshu Chavda</option>
                      <option value="Neha Sharma">Neha Sharma</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Employment / SLA Type */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Support Tier
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={employmentType}
                      onChange={(e) => setEmploymentType(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="Full Time">Tier 1 Dedicated</option>
                      <option value="Part Time">Tier 2 Standard</option>
                      <option value="Contract">On-Demand Incident</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Location */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Incident Location / Data Center
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Vadodara, Gujarat"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* SLA Target Date */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Target SLA Resolution Date <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="08 Oct 2026"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Contact Email */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Update Notification Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      placeholder="himanshu.pm@netsecinfotech.com"
                      value={workEmail}
                      onChange={(e) => setWorkEmail(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. ACCESS & STATUS */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  3
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Resolution Status &amp; Scope</h3>
                  <p className="text-xs text-slate-400">
                    Update current lifecycle state and affected subsystem modules.
                  </p>
                </div>
              </div>

              {/* Status Select & Access Level */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 items-center pt-1">
                {/* Status Toggle / Selector */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">Incident Status</label>
                  <div className="flex items-center gap-2 pt-1">
                    {['Open', 'In Progress', 'Resolved'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatus(st)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                          status === st
                            ? st === 'Resolved'
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                              : st === 'In Progress'
                              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                              : 'bg-violet-600 text-white border-violet-600 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Escalation Access Level */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Escalation Level
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={accessLevel}
                      onChange={(e) => setAccessLevel(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="Admin">Admin / Critical Override</option>
                      <option value="Standard User">Standard Engineering</option>
                      <option value="Manager">Management Review</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Module Scope Checkboxes */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100">
                <label className="text-xs font-semibold text-slate-700 block">
                  Affected Subsystems
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  {permissionsList.map((moduleName) => {
                    const isChecked = selectedPermissions.includes(moduleName);
                    return (
                      <div
                        key={moduleName}
                        onClick={() => handleTogglePermission(moduleName)}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border cursor-pointer select-none transition-all ${
                          isChecked
                            ? 'bg-blue-50/70 border-blue-200 text-blue-900 shadow-2xs'
                            : 'bg-white border-slate-200/70 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-md flex items-center justify-center border transition-all ${
                            isChecked
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <span className="text-xs font-medium">{moduleName}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* ================= RIGHT COLUMN (4 COLS) ================= */}
          <div className="lg:col-span-4 space-y-6">
            {/* 1. ASSIGNED SPECIALIST PHOTO CARD */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5 text-center">
              <div className="flex items-center gap-3 text-left">
                <div className="w-7 h-7 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shadow-2xs">
                  <User className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Assigned Specialist</h3>
                  <p className="text-[11px] text-slate-400">Responsible engineer profile.</p>
                </div>
              </div>

              {/* Avatar circle preview linking to profile */}
              <div className="pt-2 flex flex-col items-center justify-center">
                <Link href="/team/1" className="group block relative" title="View Himanshu Chavda Profile">
                  <img
                    src={photoPreview || ''}
                    alt={assignedTo}
                    className="w-28 h-28 rounded-full object-cover border-4 border-slate-50 shadow-md group-hover:ring-4 group-hover:ring-blue-500/20 transition-all"
                  />
                  <div className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-600 flex items-center justify-center shadow-sm">
                    <Camera className="w-4 h-4" />
                  </div>
                </Link>

                <div className="mt-3">
                  <Link
                    href="/team/1"
                    className="text-sm font-bold text-slate-900 hover:text-blue-600 transition-colors"
                  >
                    {assignedTo}
                  </Link>
                  <p className="text-xs text-slate-400 mt-0.5">Admin &bull; Project Lead</p>
                  <Link
                    href="/team/1"
                    className="inline-block mt-2 text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Open Full Profile &rarr;
                  </Link>
                </div>
              </div>

              {/* Upload Documentation Box */}
              <div className="border border-dashed border-slate-200 rounded-2xl p-5 space-y-2.5 bg-slate-50/40">
                <UploadCloud className="w-7 h-7 text-blue-500 mx-auto" />
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    Upload Incident Log / Screenshot
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Supported: PNG, JPG, PDF, PCAP (up to 20MB)
                  </p>
                </div>

                <label className="inline-block cursor-pointer">
                  <span className="px-4 py-1.5 rounded-xl border border-blue-200 bg-white hover:bg-blue-50/60 text-blue-600 font-semibold text-xs transition-colors inline-block shadow-2xs">
                    Choose File
                  </span>
                  <input type="file" className="hidden" />
                </label>
              </div>
            </div>

            {/* 2. ADDITIONAL INFORMATION / INCIDENT NOTES */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-2xs">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Incident Notes &amp; Findings</h3>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <span>Technical Log <span className="text-slate-400 font-normal">(Optional)</span></span>
                </label>
                <textarea
                  rows={4}
                  maxLength={300}
                  placeholder="Enter detailed technical findings, diagnostic notes or customer updates..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-3 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none shadow-2xs leading-relaxed"
                />
                <div className="text-right text-[11px] text-slate-400 font-mono">
                  {notes.length}/300
                </div>
              </div>
            </div>

            {/* ACTION BUTTONS (Cancel & Update Ticket) */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <Link
                href="/tickets"
                className="px-5 py-2.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-colors shadow-2xs"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors shadow-md shadow-blue-600/20 disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Updating...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Update Ticket</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </main>
    </>
  );
}
