'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import {
  ArrowLeft,
  UploadCloud,
  Calendar,
  Clock,
  Tag,
  Lightbulb,
  Building2,
  Globe,
  User,
  Users,
  Settings,
  FolderPlus,
  Plus,
  X,
  Check,
  ChevronDown,
  AlertCircle,
  ArrowDown,
  Image as ImageIcon,
  Bold,
  Italic,
  Underline,
  List as ListIcon,
  ListOrdered,
  Link2,
} from 'lucide-react';

export default function AddNewProjectPage() {
  const router = useRouter();

  // Form State
  const [projectName, setProjectName] = useState('');
  const [service, setService] = useState('');
  const [clientName, setClientName] = useState('');
  const [projectType, setProjectType] = useState<'Internal' | 'External (Client)'>('External (Client)');
  const [projectCode, setProjectCode] = useState('PRJ-025');
  const [priority, setPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [description, setDescription] = useState('');
  const [projectManager, setProjectManager] = useState('Himanshu Chavda');
  const [selectedTeam, setSelectedTeam] = useState<string[]>(['Himanshu Chavda', 'Aarav Patel']);

  // Settings Toggles
  const [enableTaskManagement, setEnableTaskManagement] = useState(true);
  const [enableFileSharing, setEnableFileSharing] = useState(true);
  const [setAsConfidential, setSetAsConfidential] = useState(false);
  const [sendEmailNotifications, setSendEmailNotifications] = useState(true);

  // Timeline
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('160');

  // Category & Tags
  const [category, setCategory] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([
    'Website',
    'Mobile App',
    'IT Infrastructure',
    'Maintenance',
  ]);

  // Thumbnail State
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(null);

  // Available Clients & Team from Backend
  const [availableClients, setAvailableClients] = useState<string[]>([
    'Evegah Mobility Pvt. Ltd.',
    'PINA Engineering Company',
    'Baroda Unity Premier League',
    'NetSec Infotech',
    'GINNIE',
    '3BFILMS',
    'Novus Retailers Corp',
    'Quantum FinTech Labs',
    'Apex Global Logistics',
    'Zenith Health Solutions',
    'CyberSphere Defense',
  ]);

  const [availableManagers] = useState<string[]>([
    'Himanshu Chavda',
    'Rahul Sharma',
    'Priya Patel',
    'Vikram Singh',
    'Amit Verma',
  ]);

  const [availableMembers] = useState<string[]>([
    'Himanshu Chavda',
    'Aarav Patel',
    'Priya Shah',
    'Rohan Desai',
    'Vivek Mehta',
    'Neha Sharma',
    'Jay Parmar',
    'Kunal Joshi',
    'Dev Patel',
    'Sneha Rao',
  ]);

  // Loading & Submitting
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showAddClientModal, setShowAddClientModal] = useState(false);
  const [newClientInput, setNewClientInput] = useState('');

  // Auto-fetch next project code
  useEffect(() => {
    fetch('/api/projects')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          const nextNum = data.length + 1;
          setProjectCode(`PRJ-${String(nextNum).padStart(3, '0')}`);
        }
      })
      .catch((err) => console.error(err));

    fetch('/api/clients')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const clientNames = data.map((c: any) => c.name || c.company).filter(Boolean);
          setAvailableClients((prev) => Array.from(new Set([...prev, ...clientNames])));
        }
      })
      .catch((err) => console.error(err));
  }, []);

  // Tag Handlers
  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault();
      if (!tags.includes(tagInput.trim())) {
        setTags([...tags, tagInput.trim()]);
      }
      setTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  // Thumbnail file simulation
  const handleThumbnailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setThumbnailPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Quick Client Creation
  const handleAddNewClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (newClientInput.trim()) {
      setAvailableClients((prev) => [newClientInput.trim(), ...prev]);
      setClientName(newClientInput.trim());
      setNewClientInput('');
      setShowAddClientModal(false);
    }
  };

  // Form Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim()) {
      alert('Please enter a Project Name');
      return;
    }
    if (!service) {
      alert('Please select a Service');
      return;
    }
    if (!clientName) {
      alert('Please select a Client');
      return;
    }

    try {
      setIsSubmitting(true);

      // Icon type & bg mapping
      let icon_type = 'portal';
      let icon_bg = 'bg-blue-600';
      if (service.includes('Mobile')) {
        icon_type = 'smartphone';
        icon_bg = 'bg-indigo-600';
      } else if (service.includes('Infrastructure')) {
        icon_type = 'server';
        icon_bg = 'bg-emerald-600';
      } else if (service.includes('Security')) {
        icon_type = 'shield';
        icon_bg = 'bg-amber-600';
      } else if (service.includes('Commerce')) {
        icon_type = 'shopping';
        icon_bg = 'bg-rose-500';
      }

      // Calculate days left
      let days_left = 'In Progress';
      if (endDate) {
        const diffDays = Math.ceil(
          (new Date(endDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
        );
        days_left = diffDays > 0 ? `${diffDays} days left` : 'Due today';
      }

      // Build team members objects
      const team_members = selectedTeam.map((name) => ({
        name,
        role: name === projectManager ? 'Project Manager' : 'Specialist',
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${name}`,
      }));

      const payload = {
        project_code: projectCode,
        title: projectName,
        client_name: clientName,
        service: service,
        category: category || service,
        status: 'In Progress',
        progress: 0,
        start_date: startDate || new Date().toISOString().split('T')[0],
        due_date: endDate || null,
        days_left: days_left,
        budget: '₹2,50,000',
        project_manager: projectManager,
        team_members: team_members,
        description: description,
        icon_bg: icon_bg,
        icon_type: icon_type,
        project_type: projectType,
        priority: priority,
        estimated_hours: estimatedHours,
        tags: tags,
        thumbnail: thumbnailPreview,
        settings: {
          enableTaskManagement,
          enableFileSharing,
          setAsConfidential,
          sendEmailNotifications,
        },
      };

      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        router.push('/projects');
      } else {
        alert('Failed to create project. Please verify inputs.');
      }
    } catch (err) {
      console.error('Error creating project:', err);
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
              href="/projects"
              className="w-10 h-10 flex items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back to Projects"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Add New Project</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Create a new project and start managing your tasks, team, and deliverables.
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 self-start sm:self-center">
            <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
            <span>&gt;</span>
            <Link href="/projects" className="hover:text-blue-600 transition-colors">Projects</Link>
            <span>&gt;</span>
            <span className="text-slate-700 font-semibold">Add New Project</span>
          </div>
        </div>

        {/* Form Container */}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* ================= LEFT COLUMN (8 COLS) ================= */}
          <div className="lg:col-span-8 space-y-6">
            {/* 1. PROJECT INFORMATION */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
              <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                    1
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Project Information</h3>
                    <p className="text-xs text-slate-400">Basic details about the project.</p>
                  </div>
                </div>
                <span className="text-xs text-slate-400 font-medium hidden sm:inline">
                  <span className="text-rose-500">*</span> Required fields are marked with <span className="text-rose-500">*</span>
                </span>
              </div>

              {/* Row 1: Project Name & Service */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Project Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter project name"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Service <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      required
                      value={service}
                      onChange={(e) => setService(e.target.value)}
                      className="w-full appearance-none px-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs cursor-pointer"
                    >
                      <option value="">Select service</option>
                      <option value="Web Development">Web Development</option>
                      <option value="Website Development">Website Development</option>
                      <option value="Mobile App">Mobile App</option>
                      <option value="IT Infrastructure">IT Infrastructure</option>
                      <option value="Cloud Services">Cloud Services</option>
                      <option value="Cyber Security">Cyber Security</option>
                      <option value="E-commerce">E-commerce</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Row 2: Client & Project Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Client <span className="text-rose-500">*</span>
                    </label>
                  </div>
                  <div className="relative">
                    <select
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full appearance-none px-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs cursor-pointer"
                    >
                      <option value="">Select client</option>
                      {availableClients.map((c, i) => (
                        <option key={i} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  <div className="text-right pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowAddClientModal(true)}
                      className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Add New Client
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Project Type</label>
                  <div className="flex items-center gap-6 pt-2">
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-medium">
                      <input
                        type="radio"
                        name="projectType"
                        value="Internal"
                        checked={projectType === 'Internal'}
                        onChange={() => setProjectType('Internal')}
                        className="text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                      />
                      <span>Internal</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-medium">
                      <input
                        type="radio"
                        name="projectType"
                        value="External (Client)"
                        checked={projectType === 'External (Client)'}
                        onChange={() => setProjectType('External (Client)')}
                        className="text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                      />
                      <span>External (Client)</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Row 3: Project Code & Priority */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Project Code</label>
                  <input
                    type="text"
                    placeholder="Auto-generate or enter custom code"
                    value={projectCode}
                    onChange={(e) => setProjectCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Priority</label>
                  <div className="grid grid-cols-3 gap-2">
                    {/* High */}
                    <button
                      type="button"
                      onClick={() => setPriority('High')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                        priority === 'High'
                          ? 'border-rose-300 bg-rose-50/70 text-rose-600 shadow-2xs ring-1 ring-rose-500/20'
                          : 'border-slate-200/90 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-rose-500 font-bold">!</span>
                      <span>High</span>
                    </button>

                    {/* Medium */}
                    <button
                      type="button"
                      onClick={() => setPriority('Medium')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                        priority === 'Medium'
                          ? 'border-blue-400 bg-blue-50/70 text-blue-600 shadow-2xs ring-1 ring-blue-500/20'
                          : 'border-slate-200/90 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <div className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                      <span>Medium</span>
                    </button>

                    {/* Low */}
                    <button
                      type="button"
                      onClick={() => setPriority('Low')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                        priority === 'Low'
                          ? 'border-emerald-300 bg-emerald-50/70 text-emerald-600 shadow-2xs ring-1 ring-emerald-500/20'
                          : 'border-slate-200/90 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <ArrowDown className="w-3 h-3 text-emerald-600" />
                      <span>Low</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. DESCRIPTION */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  2
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Description</h3>
                  <p className="text-xs text-slate-400">Provide a clear description and objectives.</p>
                </div>
              </div>

              {/* Rich Text Editor Simulation */}
              <div className="border border-slate-200/90 rounded-2xl overflow-hidden focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 transition-all">
                {/* Formatting Toolbar */}
                <div className="flex items-center gap-1.5 p-2 bg-slate-50/80 border-b border-slate-200/70 text-xs">
                  <div className="relative">
                    <select className="bg-transparent border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-700 pr-5 appearance-none focus:outline-none">
                      <option>Normal</option>
                      <option>Heading 1</option>
                      <option>Heading 2</option>
                    </select>
                    <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  <div className="h-4 w-px bg-slate-200 mx-1" />

                  <button
                    type="button"
                    onClick={() => setDescription((prev) => prev + '**bold text**')}
                    className="p-1.5 hover:bg-slate-200/70 rounded-lg text-slate-600"
                    title="Bold"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDescription((prev) => prev + '_italic text_')}
                    className="p-1.5 hover:bg-slate-200/70 rounded-lg text-slate-600"
                    title="Italic"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDescription((prev) => prev + '<u>underline</u>')}
                    className="p-1.5 hover:bg-slate-200/70 rounded-lg text-slate-600"
                    title="Underline"
                  >
                    <Underline className="w-3.5 h-3.5" />
                  </button>

                  <div className="h-4 w-px bg-slate-200 mx-1" />

                  <button
                    type="button"
                    onClick={() => setDescription((prev) => prev + '\n- ')}
                    className="p-1.5 hover:bg-slate-200/70 rounded-lg text-slate-600"
                    title="Bullet List"
                  >
                    <ListIcon className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDescription((prev) => prev + '\n1. ')}
                    className="p-1.5 hover:bg-slate-200/70 rounded-lg text-slate-600"
                    title="Numbered List"
                  >
                    <ListOrdered className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const url = prompt('Enter link URL:');
                      if (url) setDescription((prev) => prev + ` [link](${url})`);
                    }}
                    className="p-1.5 hover:bg-slate-200/70 rounded-lg text-slate-600"
                    title="Insert Link"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <textarea
                  rows={5}
                  maxLength={2000}
                  placeholder="Enter project description, scope, and objectives..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-4 text-xs text-slate-800 placeholder-slate-400 focus:outline-none resize-y"
                ></textarea>

                <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/40 text-right">
                  <span className="text-[11px] text-slate-400 font-medium">
                    {description.length}/2000
                  </span>
                </div>
              </div>
            </div>

            {/* 3. TEAM ASSIGNMENT */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  <Users className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Team Assignment</h3>
                  <p className="text-xs text-slate-400">Assign project manager and team members.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Project Manager */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Project Manager <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      required
                      value={projectManager}
                      onChange={(e) => setProjectManager(e.target.value)}
                      className="w-full appearance-none pl-10 pr-8 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs cursor-pointer"
                    >
                      {availableManagers.map((m, i) => (
                        <option key={i} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Team Members */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Team Members</label>
                  <div className="relative">
                    <Users className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      onChange={(e) => {
                        if (e.target.value && !selectedTeam.includes(e.target.value)) {
                          setSelectedTeam([...selectedTeam, e.target.value]);
                        }
                      }}
                      value=""
                      className="w-full appearance-none pl-10 pr-8 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs cursor-pointer"
                    >
                      <option value="">Select team members</option>
                      {availableMembers.map((m, i) => (
                        <option key={i} value={m} disabled={selectedTeam.includes(m)}>
                          {m} {selectedTeam.includes(m) ? '(Added)' : ''}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  {/* Selected Team Members Badges */}
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {selectedTeam.map((member) => (
                      <span
                        key={member}
                        className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                      >
                        <span className="w-4 h-4 rounded-full bg-blue-500 text-white text-[9px] flex items-center justify-center font-bold">
                          {member.charAt(0)}
                        </span>
                        <span>{member}</span>
                        {member !== projectManager && (
                          <button
                            type="button"
                            onClick={() => setSelectedTeam(selectedTeam.filter((m) => m !== member))}
                            className="text-slate-400 hover:text-rose-500 ml-0.5"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 4. PROJECT SETTINGS */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  <Settings className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Project Settings</h3>
                  <p className="text-xs text-slate-400">Additional settings and preferences.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* 1. Enable Task Management */}
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => setEnableTaskManagement(!enableTaskManagement)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      enableTaskManagement ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        enableTaskManagement ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <div>
                    <h4 className="font-bold text-slate-800 text-xs">Enable Task Management</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Create and manage tasks for this project
                    </p>
                  </div>
                </div>

                {/* 2. Enable File Sharing */}
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => setEnableFileSharing(!enableFileSharing)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      enableFileSharing ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        enableFileSharing ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <div>
                    <h4 className="font-bold text-slate-800 text-xs">Enable File Sharing</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Allow team to share project files
                    </p>
                  </div>
                </div>

                {/* 3. Set as Confidential */}
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => setSetAsConfidential(!setAsConfidential)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      setAsConfidential ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        setAsConfidential ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <div>
                    <h4 className="font-bold text-slate-800 text-xs">Set as Confidential</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Restrict access to selected team members
                    </p>
                  </div>
                </div>

                {/* 4. Send Email Notifications */}
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => setSendEmailNotifications(!sendEmailNotifications)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      sendEmailNotifications ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        sendEmailNotifications ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <div>
                    <h4 className="font-bold text-slate-800 text-xs">Send Email Notifications</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Notify team members about updates
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ================= RIGHT COLUMN (4 COLS) ================= */}
          <div className="lg:col-span-4 space-y-6">
            {/* 1. PROJECT THUMBNAIL */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shadow-2xs">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Project Thumbnail (Optional)</h3>
                  <p className="text-[11px] text-slate-400">Upload a project image or logo.</p>
                </div>
              </div>

              {thumbnailPreview ? (
                <div className="relative rounded-2xl overflow-hidden border border-slate-200 group">
                  <img
                    src={thumbnailPreview}
                    alt="Thumbnail preview"
                    className="w-full h-40 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setThumbnailPreview(null)}
                    className="absolute top-2 right-2 p-1.5 bg-black/60 text-white rounded-lg hover:bg-black/80"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors bg-slate-50/50 group block">
                  <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                    <UploadCloud className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-semibold text-slate-700">
                    Drag &amp; drop an image or click to upload
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Recommended size: 800x400px (JPG, PNG)
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleThumbnailChange}
                    className="hidden"
                  />
                  <div className="mt-3 inline-block px-3 py-1.5 bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold rounded-lg shadow-2xs group-hover:bg-slate-50">
                    Choose File
                  </div>
                </label>
              )}
            </div>

            {/* 2. PROJECT TIMELINE */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-2xs">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Project Timeline</h3>
                  <p className="text-[11px] text-slate-400">Set the project duration.</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Start Date <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full pl-9 pr-2 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-700">
                    End Date <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full pl-9 pr-2 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-700">Estimated Hours</label>
                <div className="relative">
                  <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="number"
                    placeholder="Enter estimated hours"
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                  />
                </div>
              </div>
            </div>

            {/* 3. TAGS & CATEGORY */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-2xs">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Tags &amp; Category</h3>
                  <p className="text-[11px] text-slate-400">Organize your project with relevant tags.</p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 text-[11px]">Category</label>
                  <div className="relative">
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full appearance-none px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs cursor-pointer"
                    >
                      <option value="">Select category</option>
                      <option value="Web Development">Web Development</option>
                      <option value="Mobile App">Mobile App</option>
                      <option value="IT Infrastructure">IT Infrastructure</option>
                      <option value="Cloud Services">Cloud Services</option>
                      <option value="Cyber Security">Cyber Security</option>
                      <option value="Maintenance">Maintenance</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 text-[11px]">Tags</label>
                  <input
                    type="text"
                    placeholder="Type a tag and press Enter"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleAddTag}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
                  />
                </div>

                {/* Pre-existing Chips */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200/80 transition-colors"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* 4. TIPS CARD */}
            <div className="bg-emerald-50/50 rounded-2xl border border-emerald-100 p-5 space-y-3">
              <div className="flex items-center gap-2 text-emerald-700">
                <Lightbulb className="w-4 h-4 text-emerald-600" />
                <h4 className="font-bold text-xs">Tips</h4>
              </div>
              <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 font-medium leading-relaxed">
                <li>Add a clear project name and description.</li>
                <li>Assign the right team members.</li>
                <li>Set realistic timelines and estimated hours.</li>
                <li>Use tags to easily organize and search projects later.</li>
              </ul>
            </div>

            {/* 5. BOTTOM ACTION BUTTONS */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <Link
                href="/projects"
                className="px-6 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs transition-colors shadow-2xs"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-2 shadow-xs transition-colors disabled:opacity-50"
              >
                <FolderPlus className="w-4 h-4" />
                <span>{isSubmitting ? 'Creating...' : 'Create Project'}</span>
              </button>
            </div>
          </div>
        </form>
      </main>

      {/* QUICK ADD CLIENT MODAL */}
      {showAddClientModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-100 max-w-sm w-full p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h4 className="font-bold text-slate-900 text-sm">Add New Client</h4>
              <button
                onClick={() => setShowAddClientModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddNewClient} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Client / Company Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Acme Corporation"
                  value={newClientInput}
                  onChange={(e) => setNewClientInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddClientModal(false)}
                  className="px-3 py-1.5 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-medium text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-600 text-white rounded-xl font-semibold text-xs hover:bg-blue-700"
                >
                  Add Client
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
