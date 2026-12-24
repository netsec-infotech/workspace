'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import {
  ArrowLeft,
  Mail,
  Building2,
  Calendar,
  Clock,
  Lock,
  UploadCloud,
  FileText,
  Plus,
  Save,
  Camera,
  ChevronDown,
  Check,
  ShieldAlert,
  LifeBuoy,
  CreditCard,
  Briefcase,
  MapPin,
  User,
} from 'lucide-react';

export default function AddNewTicketPage() {
  const router = useRouter();

  const [isSubmitting, setIsSubmitting] = useState(false);

  // 1. Basic Information
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('Evegah Mobility');
  const [project, setProject] = useState('Evegah SaaS');
  const [category, setCategory] = useState('Cyber Security');
  const [priority, setPriority] = useState('High');

  // 2. Assignment & Work Info
  const [assignedTo, setAssignedTo] = useState('Himanshu');
  const [reportingManager, setReportingManager] = useState('Rahul Patel');
  const [employmentType, setEmploymentType] = useState('Full Time');
  const [location, setLocation] = useState('Vadodara, Gujarat');
  const [dueDate, setDueDate] = useState('02 Oct 2026');
  const [workEmail, setWorkEmail] = useState('himanshu@netsecinfotech.com');

  // 3. Access & Status
  const [status, setStatus] = useState('Open');
  const [accessLevel, setAccessLevel] = useState('Admin');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([
    'Tickets',
    'Dashboard',
  ]);

  // 4. Specialist Photo & Notes
  const [photoPreview, setPhotoPreview] = useState<string | null>(
    ''
  );
  const [notes, setNotes] = useState('');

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

  const handleTogglePermission = (moduleName: string) => {
    setSelectedPermissions((prev) =>
      prev.includes(moduleName)
        ? prev.filter((p) => p !== moduleName)
        : [...prev, moduleName]
    );
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      alert('Please enter ticket subject/title');
      return;
    }
    if (!clientName.trim()) {
      alert('Please select client name');
      return;
    }

    try {
      setIsSubmitting(true);

      const payload = {
        title,
        subtitle: notes ? notes.substring(0, 60) + '...' : 'Incident logged for investigation',
        client_name: clientName,
        project: project,
        priority: priority,
        category: category,
        assigned_to: assignedTo,
        status: status,
        created_date: 'Today, ' + new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        assignee_avatar: photoPreview || '',
      };

      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        router.push('/tickets');
      } else {
        alert('Failed to create ticket. Please check details.');
      }
    } catch (err) {
      console.error('Error creating ticket:', err);
      alert('Network error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-6 md:p-8 space-y-6 max-w-[1700px] w-full mx-auto">
        {/* Top Header & Breadcrumbs */}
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
                Add Ticket
              </h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Create and log a new support ticket, issue, or service request.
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
            <span className="text-slate-900 font-semibold">Add Ticket</span>
          </div>
        </div>

        {/* 2-Column Form Container matching the UI design */}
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
                    Enter incident title, client, project and category.
                  </p>
                </div>
              </div>

              {/* Grid 2 cols */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6">
                {/* Title */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Ticket Subject <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <LifeBuoy className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. Ingress Gateway SSL handshake error"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Client Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Client <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="Evegah Mobility">Evegah Mobility</option>
                      <option value="PINA Engineering">PINA Engineering</option>
                      <option value="BUPL">BUPL</option>
                      <option value="NetSec Infotech">NetSec Infotech</option>
                      <option value="Internal">Internal</option>
                      <option value="GINNIE">GINNIE</option>
                      <option value="Quantum FinTech">Quantum FinTech</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Project */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Project <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={project}
                      onChange={(e) => setProject(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="Evegah SaaS">Evegah SaaS</option>
                      <option value="PINA Website">PINA Website</option>
                      <option value="BUPL App">BUPL App</option>
                      <option value="Company Website">Company Website</option>
                      <option value="Infrastructure">Infrastructure</option>
                      <option value="GINNIE App">GINNIE App</option>
                      <option value="Internal">Internal</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Ticket ID Auto-code */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Ticket ID <span className="text-slate-400 font-normal">(Auto Generated)</span>
                  </label>
                  <div className="relative">
                    <CreditCard className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      disabled
                      value="TK-1025 (Next in sequence)"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200/90 rounded-xl text-xs text-slate-500 font-mono shadow-2xs cursor-not-allowed"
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
                      <option value="Web Development">Web Development</option>
                      <option value="Mobile App">Mobile App</option>
                      <option value="Cloud">Cloud</option>
                      <option value="Infrastructure">Infrastructure</option>
                      <option value="Database">Database</option>
                      <option value="Network">Network</option>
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
                      <option value="High">High Priority</option>
                      <option value="Medium">Medium Priority</option>
                      <option value="Low">Low Priority</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    Assign responsible engineer and set SLA milestone.
                  </p>
                </div>
              </div>

              {/* Grid 2 cols */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6">
                {/* Assigned Specialist */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Assigned To <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={assignedTo}
                      onChange={(e) => setAssignedTo(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="Himanshu">Himanshu (Admin)</option>
                      <option value="Rahul">Rahul (Project Manager)</option>
                      <option value="Meet">Meet (Mobile Lead)</option>
                      <option value="Priya">Priya (Security Lead)</option>
                      <option value="Karan">Karan (Fullstack)</option>
                      <option value="Divyesh">Divyesh (DevOps)</option>
                      <option value="Sneha">Sneha (Frontend)</option>
                      <option value="Amit">Amit (UI/UX)</option>
                      <option value="Vishal">Vishal (App Dev)</option>
                      <option value="Neha">Neha (QA &amp; Support)</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Escalation Manager */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Reporting Manager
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

                {/* Support Tier */}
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
                    Location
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

                {/* Target SLA Date */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Target Resolution Date <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="02 Oct 2026"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Work Email */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Notification Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      placeholder="himanshu@netsecinfotech.com"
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
                  <h3 className="font-bold text-slate-900 text-sm">Status &amp; Scope</h3>
                  <p className="text-xs text-slate-400">
                    Select initial state and affected module permissions.
                  </p>
                </div>
              </div>

              {/* Status Toggle & Access Level */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 items-center pt-1">
                {/* Status Options */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">Initial Status</label>
                  <div className="flex items-center gap-2 pt-1">
                    {['Open', 'In Progress'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatus(st)}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                          status === st
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Escalation Level */}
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
                      <option value="Admin">Admin</option>
                      <option value="Standard User">Standard User</option>
                      <option value="Manager">Manager</option>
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
            {/* 1. ASSIGNED SPECIALIST PROFILE PHOTO CARD */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5 text-center">
              <div className="flex items-center gap-3 text-left">
                <div className="w-7 h-7 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shadow-2xs">
                  <User className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Assignee Profile</h3>
                  <p className="text-[11px] text-slate-400">Assigned specialist information.</p>
                </div>
              </div>

              {/* Avatar circle preview */}
              <div className="pt-2 flex justify-center">
                <div className="relative inline-block">
                  <img
                    src={photoPreview || ''}
                    alt={assignedTo}
                    className="w-28 h-28 rounded-full object-cover border-4 border-slate-50 shadow-md"
                  />
                  <label className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-600 hover:text-blue-600 flex items-center justify-center shadow-sm cursor-pointer transition-colors">
                    <Camera className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Upload Drag & Drop Box */}
              <div className="border border-dashed border-slate-200 rounded-2xl p-5 space-y-2.5 bg-slate-50/40">
                <UploadCloud className="w-7 h-7 text-blue-500 mx-auto" />
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    Drag &amp; drop an image or click to upload
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Recommended size: 400x400px (JPG, PNG)
                  </p>
                </div>

                <label className="inline-block cursor-pointer">
                  <span className="px-4 py-1.5 rounded-xl border border-blue-200 bg-white hover:bg-blue-50/60 text-blue-600 font-semibold text-xs transition-colors inline-block shadow-2xs">
                    Choose File
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* 2. ADDITIONAL INFORMATION / INCIDENT DESCRIPTION */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-2xs">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Incident Description</h3>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <span>Technical Description <span className="text-slate-400 font-normal">(Optional)</span></span>
                </label>
                <textarea
                  rows={4}
                  maxLength={300}
                  placeholder="Describe the issue, reproduction steps or server error log..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-3 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none shadow-2xs leading-relaxed"
                />
                <div className="text-right text-[11px] text-slate-400 font-mono">
                  {notes.length}/300
                </div>
              </div>
            </div>

            {/* ACTION BUTTONS (Cancel & Create Ticket) */}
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
                    <span>Creating...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>Create Ticket</span>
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
