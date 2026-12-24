'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  Briefcase,
  Users,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Plus,
  Calendar,
  MapPin,
  Eye,
  Pencil,
  Copy,
  CheckCircle2,
  Trash2,
  X,
  FileText,
  Clock,
  UserCheck,
  Filter,
} from 'lucide-react';

interface JobOpening {
  id: number;
  title: string;
  type: string;
  department: string;
  location: string;
  applicants: number;
  status: 'Open' | 'On Hold' | 'Closed';
  postedOn: string;
}

const initialJobs: JobOpening[] = [
  {
    id: 1,
    title: 'Flutter Developer',
    type: 'Full Time',
    department: 'Development',
    location: 'Vadodara',
    applicants: 24,
    status: 'Open',
    postedOn: '01 Oct 2026',
  },
  {
    id: 2,
    title: 'Backend Developer',
    type: 'Full Time',
    department: 'Development',
    location: 'Remote',
    applicants: 18,
    status: 'Open',
    postedOn: '28 Sep 2026',
  },
  {
    id: 3,
    title: 'UI/UX Designer',
    type: 'Full Time',
    department: 'Design',
    location: 'Vadodara',
    applicants: 32,
    status: 'Open',
    postedOn: '25 Sep 2026',
  },
  {
    id: 4,
    title: 'Digital Marketing Executive',
    type: 'Full Time',
    department: 'Marketing',
    location: 'Vadodara',
    applicants: 16,
    status: 'On Hold',
    postedOn: '20 Sep 2026',
  },
  {
    id: 5,
    title: 'HR Executive',
    type: 'Full Time',
    department: 'HR',
    location: 'Vadodara',
    applicants: 12,
    status: 'Open',
    postedOn: '18 Sep 2026',
  },
  {
    id: 6,
    title: 'Network Engineer',
    type: 'Full Time',
    department: 'IT Support',
    location: 'Vadodara',
    applicants: 10,
    status: 'Open',
    postedOn: '15 Sep 2026',
  },
  {
    id: 7,
    title: 'Sales Executive',
    type: 'Full Time',
    department: 'Sales',
    location: 'Vadodara',
    applicants: 8,
    status: 'Closed',
    postedOn: '01 Sep 2026',
  },
  {
    id: 8,
    title: 'Project Manager',
    type: 'Full Time',
    department: 'Operations',
    location: 'Vadodara',
    applicants: 4,
    status: 'Closed',
    postedOn: '25 Aug 2026',
  },
];

const recentApplications = [
  {
    name: 'Rohan Mehta',
    role: 'Flutter Developer',
    timeAgo: '2 hours ago',
    status: 'New',
    avatar: '',
    statusColor: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
  },
  {
    name: 'Sneha Patel',
    role: 'UI/UX Designer',
    timeAgo: '5 hours ago',
    status: 'In Review',
    initials: 'S',
    initialBg: 'bg-blue-100 text-blue-700',
    statusColor: 'bg-blue-50 text-blue-700 border border-blue-100',
  },
  {
    name: 'Amit Shah',
    role: 'Backend Developer',
    timeAgo: '1 day ago',
    status: 'Interview',
    initials: 'A',
    initialBg: 'bg-indigo-100 text-indigo-700',
    statusColor: 'bg-amber-50 text-amber-700 border border-amber-100',
  },
  {
    name: 'Priya Desai',
    role: 'Digital Marketing Executive',
    timeAgo: '1 day ago',
    status: 'Shortlisted',
    avatar: '',
    statusColor: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
  },
  {
    name: 'Karan Joshi',
    role: 'HR Executive',
    timeAgo: '2 days ago',
    status: 'Rejected',
    initials: 'K',
    initialBg: 'bg-purple-100 text-purple-700',
    statusColor: 'bg-rose-50 text-rose-700 border border-rose-100',
  },
];

export default function RecruitmentManagementPage() {
  const [jobs, setJobs] = useState<JobOpening[]>(initialJobs);
  const [activeTab, setActiveTab] = useState<'Job Openings' | 'All Candidates' | 'Hiring Pipeline'>('Job Openings');
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All Departments');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [locationFilter, setLocationFilter] = useState('All Locations');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [openActionId, setOpenActionId] = useState<number | null>(null);

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [viewDetailsJob, setViewDetailsJob] = useState<JobOpening | null>(null);
  const [editJobModal, setEditJobModal] = useState<JobOpening | null>(null);
  const [deleteConfirmJob, setDeleteConfirmJob] = useState<JobOpening | null>(null);
  const [closeConfirmJob, setCloseConfirmJob] = useState<JobOpening | null>(null);

  // New job state
  const [newJob, setNewJob] = useState({
    title: '',
    department: 'Development',
    location: 'Vadodara',
    vacancies: 1,
    type: 'Full Time',
  });

  // Filter logic
  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const matchesSearch =
        job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        job.department.toLowerCase().includes(searchQuery.toLowerCase()) ||
        job.location.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesDept =
        departmentFilter === 'All Departments' || job.department === departmentFilter;

      const matchesStatus =
        statusFilter === 'All Status' || job.status === statusFilter;

      const matchesLoc =
        locationFilter === 'All Locations' || job.location === locationFilter;

      return matchesSearch && matchesDept && matchesStatus && matchesLoc;
    });
  }, [jobs, searchQuery, departmentFilter, statusFilter, locationFilter]);

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(filteredJobs.map((j) => j.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: number) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setDepartmentFilter('All Departments');
    setStatusFilter('All Status');
    setLocationFilter('All Locations');
  };

  const handleCreateJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJob.title) return;

    const created: JobOpening = {
      id: jobs.length + 1,
      title: newJob.title,
      department: newJob.department,
      location: newJob.location,
      type: newJob.type,
      applicants: 0,
      status: 'Open',
      postedOn: '07 Oct 2026',
    };

    setJobs([created, ...jobs]);
    setShowCreateModal(false);
    showGlobalToast('Job Opening Created', `Job "${newJob.title}" posted successfully!`, 'success');
    setNewJob({
      title: '',
      department: 'Development',
      location: 'Vadodara',
      vacancies: 1,
      type: 'Full Time',
    });
  };

  const handleDuplicate = (job: JobOpening) => {
    const duplicated: JobOpening = {
      ...job,
      id: jobs.length + 1,
      title: `${job.title} (Copy)`,
      applicants: 0,
      postedOn: '07 Oct 2026',
      status: 'Open',
    };
    setJobs([duplicated, ...jobs]);
    setOpenActionId(null);
    showGlobalToast('Job Duplicated', `Duplicate for "${job.title}" created.`, 'success');
  };

  const handleCloseJob = () => {
    if (closeConfirmJob) {
      setJobs(
        jobs.map((j) => (j.id === closeConfirmJob.id ? { ...j, status: 'Closed' } : j))
      );
      showGlobalToast('Job Closed', `Job "${closeConfirmJob.title}" marked as Closed.`, 'info');
      setCloseConfirmJob(null);
    }
  };

  const handleDeleteJob = () => {
    if (deleteConfirmJob) {
      setJobs(jobs.filter((j) => j.id !== deleteConfirmJob.id));
      showGlobalToast('Job Deleted', `Job "${deleteConfirmJob.title}" removed successfully.`, 'warning');
      setDeleteConfirmJob(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAFF] flex flex-col font-sans">
      <Header />

      <main className="p-4 sm:p-6 lg:p-7 space-y-6 max-w-[1720px] w-full mx-auto flex-1">
        {/* Top Header & Breadcrumbs (Matching media_1791370350429.png) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/hrms"
              className="w-10 h-10 flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back to HRMS"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-[#111B4D] tracking-tight">Recruitment Management</h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Manage job openings, track candidates and streamline your hiring process.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-2.5">
            <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 self-start sm:self-auto">
              <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
              <span>&gt;</span>
              <Link href="/hrms" className="hover:text-blue-600 transition-colors">HRMS</Link>
              <span>&gt;</span>
              <span className="text-blue-600 font-semibold">Recruitment</span>
            </div>

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>+ Create Job Opening</span>
            </button>
          </div>
        </div>

        {/* 5 KPI Summary Cards (Matching media_1791370350429.png) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Card 1: Total Job Openings */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <Briefcase className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Total Job Openings</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">8</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">5 Active | 3 Closed</p>
            </div>
          </div>

          {/* Card 2: Total Applicants */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Total Applicants</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">124</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">This Month</p>
            </div>
          </div>

          {/* Card 3: In Review */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Search className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">In Review</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">36</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">29% of total</p>
            </div>
          </div>

          {/* Card 4: Selected */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Selected</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">8</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">6% of total</p>
            </div>
          </div>

          {/* Card 5: Rejected */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <X className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Rejected</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">52</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">42% of total</p>
            </div>
          </div>
        </div>

        {/* 2-Column Main Section (Left ~71%, Right ~29%) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (8.5 cols ≈ 71%) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Header Tabs Row & Month Selector */}
            <div className="bg-white rounded-2xl border border-slate-200 px-5 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1.5 p-1 bg-slate-100/70 rounded-xl border border-slate-200/50 font-semibold">
                {(['Job Openings', 'All Candidates', 'Hiring Pipeline'] as const).map((tab) => {
                  const isActive = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                        isActive
                          ? 'backdrop-blur-md bg-white text-[#155EEF] font-bold shadow-xs border border-white/80 ring-1 ring-blue-500/20'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <span>{tab}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>October 2026</span>
                </div>
                <button
                  type="button"
                  className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Filter Bar Row */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                {/* Search */}
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search job title, department, location..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 placeholder-slate-400 font-medium text-xs"
                  />
                </div>

                {/* Dropdowns */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[130px]">
                    <select
                      value={departmentFilter}
                      onChange={(e) => setDepartmentFilter(e.target.value)}
                      className="w-full appearance-none pl-3.5 pr-8 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="All Departments">All Departments</option>
                      <option value="Development">Development</option>
                      <option value="Design">Design</option>
                      <option value="Marketing">Marketing</option>
                      <option value="HR">HR</option>
                      <option value="IT Support">IT Support</option>
                      <option value="Sales">Sales</option>
                      <option value="Operations">Operations</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  <div className="relative min-w-[110px]">
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="w-full appearance-none pl-3.5 pr-8 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="All Status">All Status</option>
                      <option value="Open">Open</option>
                      <option value="On Hold">On Hold</option>
                      <option value="Closed">Closed</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  <div className="relative min-w-[110px]">
                    <select
                      value={locationFilter}
                      onChange={(e) => setLocationFilter(e.target.value)}
                      className="w-full appearance-none pl-3.5 pr-8 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="All Locations">All Locations</option>
                      <option value="Vadodara">Vadodara</option>
                      <option value="Remote">Remote</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>

            {/* Job Openings Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.length === filteredJobs.length && filteredJobs.length > 0}
                          onChange={(e) => handleSelectAll(e.target.checked)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </th>
                      <th className="py-3.5 px-3 w-10 text-center">#</th>
                      <th className="py-3.5 px-4">Job Title</th>
                      <th className="py-3.5 px-4">Department</th>
                      <th className="py-3.5 px-4">Location</th>
                      <th className="py-3.5 px-4">Applicants</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Posted On</th>
                      <th className="py-3.5 px-4 text-center w-16">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {filteredJobs.map((job) => {
                      const isSelected = selectedIds.includes(job.id);
                      const isMenuOpen = openActionId === job.id;

                      return (
                        <tr
                          key={job.id}
                          className={`hover:bg-blue-50/20 transition-colors ${
                            isSelected ? 'bg-blue-50/30' : ''
                          }`}
                        >
                          <td className="py-3.5 px-4 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleSelectOne(job.id)}
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </td>

                          <td className="py-3.5 px-3 text-center font-medium text-slate-400">
                            {job.id}
                          </td>

                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => setViewDetailsJob(job)}
                              className="font-bold text-[#111B4D] hover:text-blue-600 text-left block cursor-pointer tracking-tight"
                            >
                              {job.title}
                            </button>
                            <span className="text-[10px] text-slate-400 font-medium">
                              {job.type}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 font-medium text-slate-600">
                            {job.department}
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                              <MapPin className="w-3.5 h-3.5 text-slate-400" />
                              <span>{job.location}</span>
                            </span>
                          </td>

                          <td className="py-3.5 px-4 font-bold text-[#111B4D]">
                            {job.applicants}
                          </td>

                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-block px-3 py-0.5 rounded-full text-[11px] font-semibold ${
                                job.status === 'Open'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                                  : job.status === 'On Hold'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-100'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {job.status}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-slate-600 font-medium">
                            {job.postedOn}
                          </td>

                          <td className="py-3.5 px-4 text-center relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenActionId(isMenuOpen ? null : job.id);
                              }}
                              className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-all ${
                                isMenuOpen
                                  ? 'bg-blue-50 border-blue-200 text-blue-600'
                                  : 'border-slate-200 bg-white text-slate-400 hover:text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>

                            {isMenuOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-4 top-10 w-44 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-30 animate-in fade-in zoom-in-95 text-left text-xs divide-y divide-slate-100"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setViewDetailsJob(job);
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Details</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditJobModal(job);
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Edit Job</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDuplicate(job)}
                                  className="w-full px-3 py-2 font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Duplicate</span>
                                </button>
                                {job.status !== 'Closed' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCloseConfirmJob(job);
                                      setOpenActionId(null);
                                    }}
                                    className="w-full px-3 py-2 font-medium text-amber-600 hover:bg-amber-50 flex items-center gap-2"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Close Job</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteConfirmJob(job);
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Table Footer */}
              <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 font-medium">
                <div>Showing 1 to {filteredJobs.length} of {jobs.length} job openings</div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled
                    className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-400 opacity-40 transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    className="w-7 h-7 rounded-lg font-bold bg-[#155EEF] text-white shadow-xs text-xs flex items-center justify-center"
                  >
                    1
                  </button>

                  <button
                    type="button"
                    disabled
                    className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-400 opacity-40 transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (4 cols ≈ 29%) */}
          <div className="lg:col-span-4 space-y-5">
            {/* Card 1: Hiring Pipeline */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-[#155EEF]" />
                  <h3 className="text-sm font-bold text-[#111B4D]">Hiring Pipeline</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('Hiring Pipeline')}
                  className="text-xs text-[#155EEF] hover:underline font-semibold"
                >
                  View Details →
                </button>
              </div>

              <div className="space-y-3.5 text-xs">
                {[
                  { stage: 'Applied', count: 124, color: 'bg-[#155EEF]', width: '100%' },
                  { stage: 'Screening', count: 36, color: 'bg-[#7C5CFC]', width: '29%' },
                  { stage: 'Interview', count: 18, color: 'bg-amber-500', width: '15%' },
                  { stage: 'Offered', count: 10, color: 'bg-emerald-500', width: '8%' },
                  { stage: 'Joined', count: 8, color: 'bg-teal-500', width: '6%' },
                ].map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-4">
                    <span className="w-20 font-medium text-slate-600">{item.stage}</span>
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.color}`}
                        style={{ width: item.width }}
                      />
                    </div>
                    <span className="w-8 text-right font-bold text-[#111B4D]">{item.count}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 2: Recent Applications */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#155EEF]" />
                  <h3 className="text-sm font-bold text-[#111B4D]">Recent Applications</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('All Candidates')}
                  className="text-xs text-[#155EEF] hover:underline font-semibold"
                >
                  View All →
                </button>
              </div>

              <div className="space-y-3.5">
                {recentApplications.map((cand, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {cand.avatar ? (
                        <img
                          src={cand.avatar}
                          alt={cand.name}
                          className="w-8 h-8 rounded-full object-cover shrink-0 ring-1 ring-slate-100"
                        />
                      ) : (
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${cand.initialBg}`}
                        >
                          {cand.initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-[#111B4D] truncate">{cand.name}</p>
                        <p className="text-[10px] text-slate-400 font-medium truncate">
                          {cand.role}
                        </p>
                        <p className="text-[9px] text-slate-400">{cand.timeAgo}</p>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${cand.statusColor}`}
                    >
                      {cand.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* CREATE JOB OPENING MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Briefcase className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-[#111B4D]">Create Job Opening</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateJob} className="space-y-3">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Job Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Senior Frontend Engineer"
                  value={newJob.title}
                  onChange={(e) => setNewJob({ ...newJob, title: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Department</label>
                  <select
                    value={newJob.department}
                    onChange={(e) => setNewJob({ ...newJob, department: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  >
                    <option>Development</option>
                    <option>Design</option>
                    <option>Marketing</option>
                    <option>HR</option>
                    <option>IT Support</option>
                    <option>Sales</option>
                    <option>Operations</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Location</label>
                  <select
                    value={newJob.location}
                    onChange={(e) => setNewJob({ ...newJob, location: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  >
                    <option>Vadodara</option>
                    <option>Remote</option>
                    <option>Hybrid</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Employment Type</label>
                  <select
                    value={newJob.type}
                    onChange={(e) => setNewJob({ ...newJob, type: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  >
                    <option>Full Time</option>
                    <option>Part Time</option>
                    <option>Contract</option>
                    <option>Internship</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Vacancies</label>
                  <input
                    type="number"
                    min="1"
                    value={newJob.vacancies}
                    onChange={(e) => setNewJob({ ...newJob, vacancies: parseInt(e.target.value) || 1 })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Publish Opening
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* JOB DETAILS MODAL */}
      {viewDetailsJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#111B4D]">{viewDetailsJob.title}</h3>
                <p className="text-xs text-slate-400">
                  {viewDetailsJob.department} • {viewDetailsJob.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewDetailsJob(null)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl">
              <div>
                <span className="text-slate-400">Status:</span>
                <p className="font-bold text-slate-800 mt-0.5">{viewDetailsJob.status}</p>
              </div>
              <div>
                <span className="text-slate-400">Total Applicants:</span>
                <p className="font-bold text-blue-600 mt-0.5">{viewDetailsJob.applicants}</p>
              </div>
              <div>
                <span className="text-slate-400">Employment Type:</span>
                <p className="font-bold text-slate-800 mt-0.5">{viewDetailsJob.type}</p>
              </div>
              <div>
                <span className="text-slate-400">Posted On:</span>
                <p className="font-bold text-slate-800 mt-0.5">{viewDetailsJob.postedOn}</p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setViewDetailsJob(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CLOSE JOB CONFIRM MODAL */}
      {closeConfirmJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4 animate-in zoom-in-95 text-xs">
            <h3 className="text-sm font-bold text-[#111B4D]">Close Job Opening?</h3>
            <p className="text-slate-500">
              Are you sure you want to close &quot;{closeConfirmJob.title}&quot;? No new applications will be accepted.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCloseConfirmJob(null)}
                className="px-3.5 py-1.5 border rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCloseJob}
                className="px-3.5 py-1.5 bg-amber-600 text-white rounded-xl font-bold"
              >
                Close Opening
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRM MODAL */}
      {deleteConfirmJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-4 animate-in zoom-in-95 text-xs">
            <h3 className="text-sm font-bold text-rose-600">Delete Job Opening?</h3>
            <p className="text-slate-500">
              Are you sure you want to permanently delete &quot;{deleteConfirmJob.title}&quot;?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmJob(null)}
                className="px-3.5 py-1.5 border rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteJob}
                className="px-3.5 py-1.5 bg-rose-600 text-white rounded-xl font-bold"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
