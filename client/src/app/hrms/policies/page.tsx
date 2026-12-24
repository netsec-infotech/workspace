'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  FileText,
  CheckCircle2,
  FileEdit,
  Shield,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Plus,
  Download,
  Eye,
  Trash2,
  Folder,
  Calendar,
  Lock,
  DollarSign,
  Heart,
  BookOpen,
  Briefcase,
  X,
  FileCheck,
  Building,
  CheckSquare,
} from 'lucide-react';

interface PolicyRecord {
  id: number;
  title: string;
  iconColor: string;
  category: string;
  effectiveDate: string;
  lastUpdated: string;
  status: 'Active' | 'Draft' | 'Archived';
  description?: string;
}

const initialPoliciesData: PolicyRecord[] = [
  {
    id: 1,
    title: 'HR Policy',
    iconColor: 'text-blue-500 bg-blue-50',
    category: 'General',
    effectiveDate: '01 Jan 2026',
    lastUpdated: '10 Oct 2026',
    status: 'Active',
    description: 'Comprehensive guidelines covering workplace conduct, employee entitlements, and organizational structure.',
  },
  {
    id: 2,
    title: 'Leave Policy',
    iconColor: 'text-amber-500 bg-amber-50',
    category: 'Leave & Attendance',
    effectiveDate: '01 Jan 2026',
    lastUpdated: '05 Oct 2026',
    status: 'Active',
    description: 'Rules regarding annual paid leaves, casual leave, sick days, maternity/paternity leaves, and holiday calendars.',
  },
  {
    id: 3,
    title: 'Remote Work Policy',
    iconColor: 'text-blue-500 bg-blue-50',
    category: 'Workplace',
    effectiveDate: '15 Aug 2026',
    lastUpdated: '02 Oct 2026',
    status: 'Active',
    description: 'Standards for working from home, hardware allowance, data safety on external Wi-Fi, and daily standup expectations.',
  },
  {
    id: 4,
    title: 'Code of Conduct',
    iconColor: 'text-purple-500 bg-purple-50',
    category: 'General',
    effectiveDate: '01 Jan 2026',
    lastUpdated: '20 Sep 2026',
    status: 'Active',
    description: 'Ethical behavior, confidentiality, anti-bribery, professional integrity, and mutual respect in the company.',
  },
  {
    id: 5,
    title: 'IT & Data Security Policy',
    iconColor: 'text-emerald-500 bg-emerald-50',
    category: 'Security',
    effectiveDate: '01 Jan 2026',
    lastUpdated: '18 Sep 2026',
    status: 'Active',
    description: 'Password hygiene, VPN usage, access control lists, sensitive document encryption, and incident reporting.',
  },
  {
    id: 6,
    title: 'Expense Reimbursement Policy',
    iconColor: 'text-blue-500 bg-blue-50',
    category: 'Finance',
    effectiveDate: '15 Aug 2026',
    lastUpdated: '12 Sep 2026',
    status: 'Active',
    description: 'Procedure to submit travel, food, client entertainment receipts, and mileage calculation for reimbursement.',
  },
  {
    id: 7,
    title: 'Performance Review Policy',
    iconColor: 'text-teal-500 bg-teal-50',
    category: 'Performance',
    effectiveDate: '01 Jan 2026',
    lastUpdated: '10 Sep 2026',
    status: 'Active',
    description: 'Bi-annual appraisal workflow, peer reviews, KPI goal tracking, and merit-based promotion criteria.',
  },
  {
    id: 8,
    title: 'Employee Benefits Policy',
    iconColor: 'text-purple-500 bg-purple-50',
    category: 'Benefits',
    effectiveDate: '01 Jan 2026',
    lastUpdated: '05 Sep 2026',
    status: 'Active',
    description: 'Medical health insurance coverage, wellness stipends, parental support, and retirement fund matching.',
  },
  {
    id: 9,
    title: 'Anti-Harassment Policy',
    iconColor: 'text-rose-500 bg-rose-50',
    category: 'Workplace',
    effectiveDate: '01 Jan 2026',
    lastUpdated: '28 Aug 2026',
    status: 'Active',
    description: 'Zero tolerance for discriminatory behavior, POSH compliance, grievance redressal committee, and whistleblower protection.',
  },
  {
    id: 10,
    title: 'Resignation & Exit Policy',
    iconColor: 'text-amber-500 bg-amber-50',
    category: 'General',
    effectiveDate: '15 Aug 2026',
    lastUpdated: '20 Aug 2026',
    status: 'Active',
    description: 'Notice period terms, formal handover checklists, exit interviews, and final full & final settlement guidelines.',
  },
];

const policyCategories = [
  { name: 'General', count: 6, icon: BookOpen, color: 'text-blue-600 bg-blue-50' },
  { name: 'Leave & Attendance', count: 4, icon: Calendar, color: 'text-amber-600 bg-amber-50' },
  { name: 'Workplace', count: 3, icon: Building, color: 'text-teal-600 bg-teal-50' },
  { name: 'Security', count: 3, icon: Shield, color: 'text-blue-600 bg-blue-50' },
  { name: 'Finance', count: 2, icon: DollarSign, color: 'text-purple-600 bg-purple-50' },
  { name: 'Performance', count: 2, icon: CheckSquare, color: 'text-pink-600 bg-pink-50' },
  { name: 'Benefits', count: 2, icon: Heart, color: 'text-emerald-600 bg-emerald-50' },
  { name: 'Compliance', count: 2, icon: FileCheck, color: 'text-indigo-600 bg-indigo-50' },
];

const recentlyUpdatedList = [
  {
    title: 'HR Policy',
    date: 'Updated 10 Oct 2026',
    iconColor: 'text-blue-500 bg-blue-50',
  },
  {
    title: 'Leave Policy',
    date: 'Updated 05 Oct 2026',
    iconColor: 'text-amber-500 bg-amber-50',
  },
  {
    title: 'Remote Work Policy',
    date: 'Updated 02 Oct 2026',
    iconColor: 'text-emerald-500 bg-emerald-50',
  },
  {
    title: 'Code of Conduct',
    date: 'Updated 20 Sep 2026',
    iconColor: 'text-purple-500 bg-purple-50',
  },
  {
    title: 'IT & Data Security Policy',
    date: 'Updated 18 Sep 2026',
    iconColor: 'text-blue-500 bg-blue-50',
  },
];

const quickLinksList = [
  {
    title: 'Employee Handbook',
    bg: 'bg-blue-50/70 border-blue-100 hover:bg-blue-100/70 text-blue-700',
    iconColor: 'text-blue-600 bg-blue-100',
    icon: BookOpen,
  },
  {
    title: 'IT Guidelines',
    bg: 'bg-emerald-50/70 border-emerald-100 hover:bg-emerald-100/70 text-emerald-700',
    iconColor: 'text-emerald-600 bg-emerald-100',
    icon: Shield,
  },
  {
    title: 'Leave Policy',
    bg: 'bg-amber-50/70 border-amber-100 hover:bg-amber-100/70 text-amber-700',
    iconColor: 'text-amber-600 bg-amber-100',
    icon: Calendar,
  },
  {
    title: 'Code of Conduct',
    bg: 'bg-purple-50/70 border-purple-100 hover:bg-purple-100/70 text-purple-700',
    iconColor: 'text-purple-600 bg-purple-100',
    icon: FileText,
  },
];

export default function PoliciesManagementPage() {
  const [policies, setPolicies] = useState<PolicyRecord[]>(initialPoliciesData);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [openActionId, setOpenActionId] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [previewPolicy, setPreviewPolicy] = useState<PolicyRecord | null>(null);

  // New Policy form state
  const [newPolicy, setNewPolicy] = useState({
    title: '',
    category: 'General',
    effectiveDate: '01 Oct 2026',
    status: 'Active' as PolicyRecord['status'],
    description: '',
  });

  const filteredList = useMemo(() => {
    return policies.filter((p) => {
      const matchesSearch =
        p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesCategory =
        categoryFilter === 'All Categories' || p.category === categoryFilter;

      const matchesStatus =
        statusFilter === 'All Status' || p.status === statusFilter;

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [policies, searchQuery, categoryFilter, statusFilter]);

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(filteredList.map((i) => i.id));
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
    setCategoryFilter('All Categories');
    setStatusFilter('All Status');
  };

  const getStatusBadge = (status: PolicyRecord['status']) => {
    switch (status) {
      case 'Active':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-100 font-semibold';
      case 'Draft':
        return 'bg-amber-50 text-amber-700 border border-amber-100 font-semibold';
      case 'Archived':
        return 'bg-slate-100 text-slate-700 border border-slate-200 font-semibold';
      default:
        return 'bg-slate-50 text-slate-700 border border-slate-200 font-semibold';
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPolicy.title) return;

    const added: PolicyRecord = {
      id: policies.length + 1,
      title: newPolicy.title,
      iconColor: 'text-blue-500 bg-blue-50',
      category: newPolicy.category,
      effectiveDate: newPolicy.effectiveDate,
      lastUpdated: '07 Oct 2026',
      status: newPolicy.status,
      description: newPolicy.description || 'Company standard policy guideline.',
    };

    setPolicies([added, ...policies]);
    setShowAddModal(false);
    showGlobalToast('Policy Created', `Policy "${newPolicy.title}" created successfully!`, 'success');
    setNewPolicy({
      title: '',
      category: 'General',
      effectiveDate: '01 Oct 2026',
      status: 'Active',
      description: '',
    });
  };

  return (
    <div className="min-h-screen bg-[#F7FAFF] flex flex-col font-sans">
      <Header />

      <main className="p-4 sm:p-6 lg:p-7 space-y-6 max-w-[1720px] w-full mx-auto flex-1">
        {/* Top Header & Breadcrumbs */}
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
              <h1 className="text-2xl font-bold text-[#111B4D] tracking-tight">Policies Management</h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Manage company policies, guidelines and announcements.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-2.5">
            <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 self-start sm:self-auto">
              <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
              <span>&gt;</span>
              <Link href="/hrms" className="hover:text-blue-600 transition-colors">HRMS</Link>
              <span>&gt;</span>
              <span className="text-blue-600 font-semibold">Policies</span>
            </div>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Add Policy</span>
            </button>
          </div>
        </div>

        {/* 4 KPI Summary Cards (Matching media_1791361946750.jpg) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {/* Card 1: Total Policies */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Total Policies</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">24</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">All Categories</p>
            </div>
          </div>

          {/* Card 2: Active Policies */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Active Policies</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">20</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Currently Active</p>
            </div>
          </div>

          {/* Card 3: Draft Policies */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <FileEdit className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Draft Policies</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">2</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">In Preparation</p>
            </div>
          </div>

          {/* Card 4: Archived Policies */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Archived Policies</p>
              <h3 className="text-2xl font-bold text-[#111B4D] tracking-tight mt-0.5">2</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Not Active</p>
            </div>
          </div>
        </div>

        {/* 2-Column Main Section (Left ~71%, Right ~29%) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (8.5 cols ≈ 71%) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Filter Bar Row */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                {/* Search */}
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search policy title, description..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 placeholder-slate-400 font-medium text-xs"
                  />
                </div>

                {/* Dropdowns */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[140px]">
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="w-full appearance-none pl-3.5 pr-8 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="All Categories">All Categories</option>
                      <option value="General">General</option>
                      <option value="Leave & Attendance">Leave & Attendance</option>
                      <option value="Workplace">Workplace</option>
                      <option value="Security">Security</option>
                      <option value="Finance">Finance</option>
                      <option value="Performance">Performance</option>
                      <option value="Benefits">Benefits</option>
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
                      <option value="Active">Active</option>
                      <option value="Draft">Draft</option>
                      <option value="Archived">Archived</option>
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

            {/* Policies Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.length === filteredList.length && filteredList.length > 0}
                          onChange={(e) => handleSelectAll(e.target.checked)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </th>
                      <th className="py-3.5 px-3 w-10 text-center">#</th>
                      <th className="py-3.5 px-4">Policy Title</th>
                      <th className="py-3.5 px-4">Category</th>
                      <th className="py-3.5 px-4">Effective Date</th>
                      <th className="py-3.5 px-4">Last Updated</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-center w-16">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                    {filteredList.map((item) => {
                      const isSelected = selectedIds.includes(item.id);
                      const isMenuOpen = openActionId === item.id;

                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-blue-50/20 transition-colors ${
                            isSelected ? 'bg-blue-50/30' : ''
                          }`}
                        >
                          <td className="py-3.5 px-4 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleSelectOne(item.id)}
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </td>

                          <td className="py-3.5 px-3 text-center font-medium text-slate-400">
                            {item.id}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.iconColor}`}>
                                <FileText className="w-3.5 h-3.5" />
                              </div>
                              <span
                                className="font-bold text-[#111B4D] hover:text-blue-600 cursor-pointer"
                                onClick={() => setPreviewPolicy(item)}
                              >
                                {item.title}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 font-medium text-slate-600">
                            {item.category}
                          </td>

                          <td className="py-3.5 px-4 text-slate-700 font-medium">
                            {item.effectiveDate}
                          </td>

                          <td className="py-3.5 px-4 text-slate-700 font-medium">
                            {item.lastUpdated}
                          </td>

                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-block px-3 py-0.5 rounded-full text-[11px] ${getStatusBadge(
                                item.status
                              )}`}
                            >
                              {item.status}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenActionId(isMenuOpen ? null : item.id);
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
                                className="absolute right-4 top-10 w-40 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-30 animate-in fade-in zoom-in-95 text-left text-xs divide-y divide-slate-100"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewPolicy(item);
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Policy</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    alert(`Downloading ${item.title}.pdf...`);
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download PDF</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirm(`Archive ${item.title}?`)) {
                                      setPolicies(
                                        policies.map((p) =>
                                          p.id === item.id ? { ...p, status: 'Archived' } : p
                                        )
                                      );
                                      showGlobalToast('Policy Archived', `Policy "${item.title}" moved to archive.`, 'info');
                                    }
                                    setOpenActionId(null);
                                  }}
                                  className="w-full px-3 py-2 font-medium text-amber-600 hover:bg-amber-50 flex items-center gap-2"
                                >
                                  <Shield className="w-3.5 h-3.5" />
                                  <span>Archive</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirm(`Delete ${item.title}?`)) {
                                      setPolicies(policies.filter((p) => p.id !== item.id));
                                      showGlobalToast('Policy Deleted', `Policy "${item.title}" was removed.`, 'warning');
                                    }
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
                <div>Showing 1 to 10 of 24 policies</div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled
                    className="w-8 h-8 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-400 opacity-40 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    className="w-8 h-8 rounded-xl font-bold bg-[#155EEF] text-white shadow-xs text-xs flex items-center justify-center"
                  >
                    1
                  </button>
                  <button
                    type="button"
                    className="w-8 h-8 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs flex items-center justify-center"
                  >
                    2
                  </button>
                  <button
                    type="button"
                    className="w-8 h-8 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs flex items-center justify-center"
                  >
                    3
                  </button>

                  <button
                    type="button"
                    className="w-8 h-8 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (4 cols ≈ 29%) */}
          <div className="lg:col-span-4 space-y-5">
            {/* Card 1: Policy Categories */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3.5">
              <div className="flex items-center gap-2">
                <Folder className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-[#111B4D]">Policy Categories</h3>
              </div>

              <div className="space-y-1.5">
                {policyCategories.map((cat, idx) => {
                  const Icon = cat.icon;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCategoryFilter(cat.name)}
                      className="w-full flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 transition-colors text-xs text-left group"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${cat.color}`}>
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-semibold text-slate-700 group-hover:text-blue-600 transition-colors">
                          {cat.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-400 group-hover:text-blue-600">
                        <span className="font-bold text-[#111B4D]">{cat.count}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card 2: Recently Updated */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-[#111B4D]">Recently Updated</h3>
                </div>
                <button type="button" className="text-xs text-blue-600 hover:underline font-semibold">
                  View All →
                </button>
              </div>

              <div className="space-y-3">
                {recentlyUpdatedList.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.iconColor}`}>
                        <FileText className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-[#111B4D] truncate">{item.title}</p>
                        <p className="text-[10px] text-slate-400 font-medium">{item.date}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 3: Quick Links */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3.5">
              <div className="flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-[#111B4D]">Quick Links</h3>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {quickLinksList.map((ql, idx) => {
                  const Icon = ql.icon;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => alert(`Opening ${ql.title}`)}
                      className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer ${ql.bg}`}
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${ql.iconColor}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-bold leading-tight">{ql.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ADD POLICY MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-[#111B4D]">Create New Policy</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Policy Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Travel & Accommodation Policy"
                  value={newPolicy.title}
                  onChange={(e) => setNewPolicy({ ...newPolicy, title: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Category</label>
                  <select
                    value={newPolicy.category}
                    onChange={(e) => setNewPolicy({ ...newPolicy, category: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                  >
                    <option value="General">General</option>
                    <option value="Leave & Attendance">Leave & Attendance</option>
                    <option value="Workplace">Workplace</option>
                    <option value="Security">Security</option>
                    <option value="Finance">Finance</option>
                    <option value="Performance">Performance</option>
                    <option value="Benefits">Benefits</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Status</label>
                  <select
                    value={newPolicy.status}
                    onChange={(e) =>
                      setNewPolicy({
                        ...newPolicy,
                        status: e.target.value as PolicyRecord['status'],
                      })
                    }
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                  >
                    <option value="Active">Active</option>
                    <option value="Draft">Draft</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Effective Date</label>
                <input
                  type="date"
                  value={newPolicy.effectiveDate}
                  onChange={(e) => setNewPolicy({ ...newPolicy, effectiveDate: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Policy Description / Summary</label>
                <textarea
                  rows={3}
                  placeholder="Outline key objectives, responsibilities, and procedural requirements..."
                  value={newPolicy.description}
                  onChange={(e) => setNewPolicy({ ...newPolicy, description: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-semibold text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl font-semibold text-xs shadow-xs transition-colors"
                >
                  Publish Policy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POLICY PREVIEW MODAL */}
      {previewPolicy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${previewPolicy.iconColor}`}>
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#111B4D]">{previewPolicy.title}</h3>
                  <p className="text-xs text-slate-400 font-medium">
                    {previewPolicy.category} • Effective: {previewPolicy.effectiveDate}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPolicy(null)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Status:</span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] ${getStatusBadge(previewPolicy.status)}`}>
                  {previewPolicy.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Effective Date:</span>
                <span className="font-semibold text-slate-800">{previewPolicy.effectiveDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Last Revised:</span>
                <span className="font-semibold text-slate-800">{previewPolicy.lastUpdated}</span>
              </div>
            </div>

            <div className="p-4 border border-slate-200 rounded-xl text-xs space-y-2 bg-white">
              <h4 className="font-bold text-[#111B4D]">Policy Content</h4>
              <p className="text-slate-600 leading-relaxed">
                {previewPolicy.description || 'This document contains standard operating procedures and organizational expectations.'}
              </p>
              <p className="text-slate-500 text-[11px] pt-1">
                All full-time and contractual employees at NetSec Infotech are required to acknowledge and comply with the provisions outlined in this policy.
              </p>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => alert(`Downloading ${previewPolicy.title}.pdf...`)}
                className="px-3.5 py-2 border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 font-semibold text-xs flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewPolicy(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
