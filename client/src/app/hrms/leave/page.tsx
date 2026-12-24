'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/Header';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  XCircle,
  Bed,
  Search,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  MoreHorizontal,
  Check,
  X,
  Eye,
  FileText,
  User,
  Building,
  AlertCircle,
  Download,
} from 'lucide-react';

interface LeaveRequest {
  id: number;
  empId: string;
  name: string;
  avatar: string;
  department: string;
  leaveType: string;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string;
  status: 'Approved' | 'Pending' | 'Rejected';
  appliedOn: string;
  attachment?: string;
}

const initialLeaveRequests: LeaveRequest[] = [
  {
    id: 1,
    empId: 'NSI001',
    name: 'Himanshu Chavda',
    avatar: '',
    department: 'Development',
    leaveType: 'Casual Leave',
    fromDate: '05 Oct 2026',
    toDate: '06 Oct 2026',
    days: 2,
    reason: 'Personal work',
    status: 'Approved',
    appliedOn: '01 Oct 2026',
    attachment: 'medical_certificate.pdf',
  },
  {
    id: 2,
    empId: 'NSI002',
    name: 'Neha Sharma',
    avatar: '',
    department: 'HR',
    leaveType: 'Sick Leave',
    fromDate: '07 Oct 2026',
    toDate: '07 Oct 2026',
    days: 1,
    reason: 'Fever',
    status: 'Pending',
    appliedOn: '06 Oct 2026',
    attachment: 'doctor_prescription.pdf',
  },
  {
    id: 3,
    empId: 'NSI003',
    name: 'Rahul Patel',
    avatar: '',
    department: 'Backend Team',
    leaveType: 'Annual Leave',
    fromDate: '12 Oct 2026',
    toDate: '16 Oct 2026',
    days: 5,
    reason: 'Family function',
    status: 'Approved',
    appliedOn: '28 Sep 2026',
    attachment: 'invitation_card.pdf',
  },
  {
    id: 4,
    empId: 'NSI004',
    name: 'Pooja Verma',
    avatar: '',
    department: 'Finance',
    leaveType: 'Casual Leave',
    fromDate: '10 Oct 2026',
    toDate: '10 Oct 2026',
    days: 1,
    reason: 'Personal work',
    status: 'Rejected',
    appliedOn: '05 Oct 2026',
  },
  {
    id: 5,
    empId: 'NSI005',
    name: 'Amit Mehta',
    avatar: '',
    department: 'Marketing',
    leaveType: 'Work From Home',
    fromDate: '08 Oct 2026',
    toDate: '08 Oct 2026',
    days: 1,
    reason: 'Client meeting',
    status: 'Approved',
    appliedOn: '07 Oct 2026',
  },
  {
    id: 6,
    empId: 'NSI006',
    name: 'Karan Shah',
    avatar: '',
    department: 'Operations',
    leaveType: 'Sick Leave',
    fromDate: '14 Oct 2026',
    toDate: '15 Oct 2026',
    days: 2,
    reason: 'Not well',
    status: 'Pending',
    appliedOn: '10 Oct 2026',
    attachment: 'medical_slip.pdf',
  },
  {
    id: 7,
    empId: 'NSI007',
    name: 'Priya Desai',
    avatar: '',
    department: 'Development',
    leaveType: 'Maternity Leave',
    fromDate: '20 Oct 2026',
    toDate: '30 Oct 2026',
    days: 11,
    reason: 'Maternity leave',
    status: 'Approved',
    appliedOn: '01 Oct 2026',
    attachment: 'maternity_documents.pdf',
  },
  {
    id: 8,
    empId: 'NSI008',
    name: 'Vishal Parmar',
    avatar: '',
    department: 'Backend Team',
    leaveType: 'Casual Leave',
    fromDate: '22 Oct 2026',
    toDate: '22 Oct 2026',
    days: 1,
    reason: 'Personal work',
    status: 'Approved',
    appliedOn: '21 Oct 2026',
  },
  {
    id: 9,
    empId: 'NSI009',
    name: 'Rohit Chavda',
    avatar: '',
    department: 'Support',
    leaveType: 'Unpaid Leave',
    fromDate: '25 Oct 2026',
    toDate: '26 Oct 2026',
    days: 2,
    reason: 'Personal reason',
    status: 'Pending',
    appliedOn: '22 Oct 2026',
  },
  {
    id: 10,
    empId: 'NSI010',
    name: 'Jatin Rohit',
    avatar: '',
    department: 'Design',
    leaveType: 'Casual Leave',
    fromDate: '28 Oct 2026',
    toDate: '28 Oct 2026',
    days: 1,
    reason: 'Personal work',
    status: 'Approved',
    appliedOn: '24 Oct 2026',
  },
  {
    id: 11,
    empId: 'NSI011',
    name: 'Suresh Patel',
    avatar: '',
    department: 'Operations',
    leaveType: 'Casual Leave',
    fromDate: '29 Oct 2026',
    toDate: '30 Oct 2026',
    days: 2,
    reason: 'Home renovation',
    status: 'Approved',
    appliedOn: '25 Oct 2026',
  },
  {
    id: 12,
    empId: 'NSI012',
    name: 'Sneha Dave',
    avatar: '',
    department: 'HR',
    leaveType: 'Sick Leave',
    fromDate: '30 Oct 2026',
    toDate: '31 Oct 2026',
    days: 2,
    reason: 'Migraine',
    status: 'Pending',
    appliedOn: '28 Oct 2026',
  },
];

export default function LeaveManagementPage() {
  const [requests, setRequests] = useState<LeaveRequest[]>(initialLeaveRequests);
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All Departments');
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('All Leave Types');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [openActionId, setOpenActionId] = useState<number | null>(3); // Keep row 3 open initially matching user screenshot
  const [selectedLeaveDetail, setSelectedLeaveDetail] = useState<LeaveRequest | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Filtered requests
  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      const matchesSearch =
        req.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        req.empId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        req.leaveType.toLowerCase().includes(searchQuery.toLowerCase()) ||
        req.reason.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesDepartment =
        departmentFilter === 'All Departments' || req.department === departmentFilter;

      const matchesLeaveType =
        leaveTypeFilter === 'All Leave Types' || req.leaveType === leaveTypeFilter;

      const matchesStatus =
        statusFilter === 'All Status' || req.status === statusFilter;

      return matchesSearch && matchesDepartment && matchesLeaveType && matchesStatus;
    });
  }, [requests, searchQuery, departmentFilter, leaveTypeFilter, statusFilter]);

  // Paginated requests
  const paginatedRequests = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredRequests.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredRequests, currentPage]);

  const totalPages = Math.ceil(filteredRequests.length / itemsPerPage) || 1;

  // Selection handlers
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(paginatedRequests.map((r) => r.id));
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

  // Status changer
  const handleUpdateStatus = (id: number, newStatus: 'Approved' | 'Rejected') => {
    setRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: newStatus } : r))
    );
    setOpenActionId(null);
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setDepartmentFilter('All Departments');
    setLeaveTypeFilter('All Leave Types');
    setStatusFilter('All Status');
    setCurrentPage(1);
  };

  // Style badge helpers
  const getLeaveTypeBadge = (type: string) => {
    switch (type) {
      case 'Casual Leave':
        return 'bg-blue-50 text-blue-600 font-medium';
      case 'Sick Leave':
        return 'bg-rose-50 text-rose-600 font-medium';
      case 'Annual Leave':
        return 'bg-purple-50 text-purple-600 font-medium';
      case 'Work From Home':
        return 'bg-amber-50 text-amber-700 font-medium';
      case 'Maternity Leave':
        return 'bg-indigo-50 text-indigo-700 font-medium';
      case 'Unpaid Leave':
        return 'bg-slate-100 text-slate-700 font-medium';
      default:
        return 'bg-slate-50 text-slate-700 font-medium';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Approved':
        return 'bg-emerald-50 text-emerald-700 font-semibold';
      case 'Pending':
        return 'bg-amber-50 text-amber-700 font-semibold';
      case 'Rejected':
        return 'bg-rose-50 text-rose-700 font-semibold';
      default:
        return 'bg-slate-50 text-slate-700 font-semibold';
    }
  };

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-7 space-y-6 max-w-[1720px] w-full mx-auto">
        {/* Top Header & Breadcrumbs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/hrms"
              className="w-10 h-10 flex items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back to HRMS"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-blue-700 tracking-tight">Leave Management</h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                View and manage employee leave requests.
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 self-start sm:self-auto">
            <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
            <span>&gt;</span>
            <Link href="/hrms" className="hover:text-blue-600 transition-colors">HRMS</Link>
            <span>&gt;</span>
            <span className="text-blue-600 font-semibold">Leave</span>
          </div>
        </div>

        {/* 5 KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Card 1: Total Leave Requests */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Total Leave Requests</p>
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">12</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">This Month</p>
            </div>
          </div>

          {/* Card 2: Approved */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Approved</p>
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">8</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">67% of total</p>
            </div>
          </div>

          {/* Card 3: Pending */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Pending</p>
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">2</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">17% of total</p>
            </div>
          </div>

          {/* Card 4: Rejected */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <XCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">Rejected</p>
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">1</h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">8% of total</p>
            </div>
          </div>

          {/* Card 5: On Leave Today */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center shrink-0">
              <Bed className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 font-medium">On Leave Today</p>
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">3</h3>
              <Link
                href="/hrms/employees"
                className="text-[11px] text-blue-600 hover:text-blue-700 font-semibold mt-0.5 inline-flex items-center gap-0.5 group"
              >
                <span>View Employees</span>
                <span className="group-hover:translate-x-0.5 transition-transform">→</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Search & Filters Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 text-xs">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[280px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by employee name, leave type, reason..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 placeholder-slate-400 font-medium"
              />
            </div>

            {/* Filter Dropdowns */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              {/* Department */}
              <div className="relative min-w-[140px] flex-1 sm:flex-initial">
                <select
                  value={departmentFilter}
                  onChange={(e) => {
                    setDepartmentFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full appearance-none pl-3.5 pr-8 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                >
                  <option value="All Departments">All Departments</option>
                  <option value="Development">Development</option>
                  <option value="Backend Team">Backend Team</option>
                  <option value="HR">HR</option>
                  <option value="Finance">Finance</option>
                  <option value="Marketing">Marketing</option>
                  <option value="Operations">Operations</option>
                  <option value="Support">Support</option>
                  <option value="Design">Design</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Leave Type */}
              <div className="relative min-w-[140px] flex-1 sm:flex-initial">
                <select
                  value={leaveTypeFilter}
                  onChange={(e) => {
                    setLeaveTypeFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full appearance-none pl-3.5 pr-8 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                >
                  <option value="All Leave Types">All Leave Types</option>
                  <option value="Casual Leave">Casual Leave</option>
                  <option value="Sick Leave">Sick Leave</option>
                  <option value="Annual Leave">Annual Leave</option>
                  <option value="Work From Home">Work From Home</option>
                  <option value="Maternity Leave">Maternity Leave</option>
                  <option value="Unpaid Leave">Unpaid Leave</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Status */}
              <div className="relative min-w-[120px] flex-1 sm:flex-initial">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full appearance-none pl-3.5 pr-8 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium text-slate-700 cursor-pointer"
                >
                  <option value="All Status">All Status</option>
                  <option value="Approved">Approved</option>
                  <option value="Pending">Pending</option>
                  <option value="Rejected">Rejected</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Date Range Picker Placeholder */}
              <div className="flex items-center gap-2 px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-700 font-medium cursor-pointer hover:bg-slate-100/70 transition-colors shrink-0">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>01 Oct 2026 - 31 Oct 2026</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              {/* Clear Filter Button */}
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-3.5 py-2.5 border border-slate-200 text-blue-600 hover:bg-blue-50 rounded-xl font-semibold transition-colors shrink-0"
              >
                Clear
              </button>
            </div>
          </div>
        </div>

        {/* Leave Requests Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1100px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <th className="py-3.5 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        paginatedRequests.length > 0 &&
                        paginatedRequests.every((r) => selectedIds.includes(r.id))
                      }
                      onChange={(e) => handleSelectAll(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-3.5 px-3 w-12 text-center">#</th>
                  <th className="py-3.5 px-4">Employee</th>
                  <th className="py-3.5 px-4">Department</th>
                  <th className="py-3.5 px-4">Leave Type</th>
                  <th className="py-3.5 px-4">From Date</th>
                  <th className="py-3.5 px-4">To Date</th>
                  <th className="py-3.5 px-3 text-center">Days</th>
                  <th className="py-3.5 px-4">Reason</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Applied On</th>
                  <th className="py-3.5 px-4 text-center w-16">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {paginatedRequests.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-12 text-center text-slate-400">
                      No leave requests found matching your filter criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedRequests.map((req) => {
                    const isSelected = selectedIds.includes(req.id);
                    const isMenuOpen = openActionId === req.id;

                    return (
                      <tr
                        key={req.id}
                        className={`hover:bg-blue-50/30 transition-colors ${
                          isSelected ? 'bg-blue-50/20' : ''
                        }`}
                      >
                        {/* Checkbox */}
                        <td className="py-3.5 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleSelectOne(req.id)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>

                        {/* Row Number */}
                        <td className="py-3.5 px-3 text-center font-medium text-slate-400">
                          {req.id}
                        </td>

                        {/* Employee (Avatar, Name, ID) */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={req.avatar}
                              alt={req.name}
                              className="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-slate-100"
                            />
                            <div>
                              <p className="font-bold text-slate-900 tracking-tight leading-tight">
                                {req.name}
                              </p>
                              <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                                {req.empId}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Department */}
                        <td className="py-3.5 px-4 font-medium text-slate-600">
                          {req.department}
                        </td>

                        {/* Leave Type Pill */}
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-block px-3 py-1 rounded-full text-xs ${getLeaveTypeBadge(
                              req.leaveType
                            )}`}
                          >
                            {req.leaveType}
                          </span>
                        </td>

                        {/* From Date */}
                        <td className="py-3.5 px-4 font-medium text-slate-700">
                          {req.fromDate}
                        </td>

                        {/* To Date */}
                        <td className="py-3.5 px-4 font-medium text-slate-700">
                          {req.toDate}
                        </td>

                        {/* Days */}
                        <td className="py-3.5 px-3 text-center font-bold text-slate-800">
                          {req.days}
                        </td>

                        {/* Reason */}
                        <td className="py-3.5 px-4 text-slate-600 max-w-[180px] truncate">
                          {req.reason}
                        </td>

                        {/* Status Pill */}
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-block px-3 py-1 rounded-full text-xs ${getStatusBadge(
                              req.status
                            )}`}
                          >
                            {req.status}
                          </span>
                        </td>

                        {/* Applied On */}
                        <td className="py-3.5 px-4 font-medium text-slate-600">
                          {req.appliedOn}
                        </td>

                        {/* Action Menu Popover */}
                        <td className="py-3.5 px-4 text-center relative">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenActionId(isMenuOpen ? null : req.id);
                            }}
                            className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all ${
                              isMenuOpen
                                ? 'bg-blue-50 border-blue-200 text-blue-600'
                                : 'border-slate-200 bg-white text-slate-400 hover:text-slate-700 hover:bg-slate-50'
                            }`}
                            title="Actions"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          {/* Action Popover Menu (Matches media_1791281944200.png) */}
                          {isMenuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-4 top-12 w-44 bg-white rounded-2xl border border-slate-200 shadow-xl py-2 z-30 animate-in fade-in zoom-in-95 text-left"
                            >
                              <button
                                type="button"
                                onClick={() => handleUpdateStatus(req.id, 'Approved')}
                                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-emerald-50 hover:text-emerald-700 flex items-center gap-2.5 transition-colors"
                              >
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                <span>Approve</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleUpdateStatus(req.id, 'Rejected')}
                                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-rose-50 hover:text-rose-700 flex items-center gap-2.5 transition-colors"
                              >
                                <XCircle className="w-4 h-4 text-rose-600" />
                                <span>Reject</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLeaveDetail(req);
                                  setOpenActionId(null);
                                }}
                                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2.5 transition-colors"
                              >
                                <Eye className="w-4 h-4 text-blue-600" />
                                <span>View Details</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  alert(req.attachment ? `Opening ${req.attachment}` : 'No document attached');
                                  setOpenActionId(null);
                                }}
                                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                              >
                                <FileText className="w-4 h-4 text-slate-500" />
                                <span>View Attachment</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Table Footer with Pagination */}
          <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 font-medium">
            <div>
              Showing {Math.min(1, filteredRequests.length)} to{' '}
              {Math.min(currentPage * itemsPerPage, filteredRequests.length)} of {filteredRequests.length} requests
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="w-8 h-8 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                const isActive = page === currentPage;
                return (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    className={`w-8 h-8 rounded-xl font-bold transition-all text-xs ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {page}
                  </button>
                );
              })}

              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="w-8 h-8 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-blue-600 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Leave Details Modal */}
      {selectedLeaveDetail && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in"
          onClick={() => setSelectedLeaveDetail(null)}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-5 animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Leave Request Details</h3>
                  <p className="text-xs text-slate-400">Request #{selectedLeaveDetail.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLeaveDetail(null)}
                className="w-8 h-8 rounded-xl border border-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Employee Banner */}
            <div className="flex items-center gap-3.5 p-3.5 bg-slate-50 rounded-2xl border border-slate-100">
              <img
                src={selectedLeaveDetail.avatar}
                alt={selectedLeaveDetail.name}
                className="w-12 h-12 rounded-full object-cover shadow-xs"
              />
              <div className="flex-1 min-w-0">
                <h4 className="font-bold text-slate-900 text-sm">{selectedLeaveDetail.name}</h4>
                <p className="text-xs text-slate-500">{selectedLeaveDetail.department} • {selectedLeaveDetail.empId}</p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs ${getStatusBadge(selectedLeaveDetail.status)}`}>
                {selectedLeaveDetail.status}
              </span>
            </div>

            {/* Leave Details Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 block mb-0.5">Leave Type</span>
                <span className="font-bold text-slate-800">{selectedLeaveDetail.leaveType}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 block mb-0.5">Total Duration</span>
                <span className="font-bold text-slate-800">{selectedLeaveDetail.days} Day(s)</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 block mb-0.5">From Date</span>
                <span className="font-bold text-slate-800">{selectedLeaveDetail.fromDate}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 block mb-0.5">To Date</span>
                <span className="font-bold text-slate-800">{selectedLeaveDetail.toDate}</span>
              </div>
            </div>

            {/* Reason */}
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 text-xs">
              <span className="text-slate-400 font-medium block mb-1">Reason for Leave</span>
              <p className="text-slate-800 font-semibold">{selectedLeaveDetail.reason}</p>
            </div>

            {/* Attachment preview if present */}
            {selectedLeaveDetail.attachment && (
              <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span className="font-semibold text-slate-800">{selectedLeaveDetail.attachment}</span>
                </div>
                <button
                  type="button"
                  onClick={() => alert(`Downloading ${selectedLeaveDetail.attachment}`)}
                  className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedLeaveDetail(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleUpdateStatus(selectedLeaveDetail.id, 'Rejected');
                    setSelectedLeaveDetail(null);
                  }}
                  className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleUpdateStatus(selectedLeaveDetail.id, 'Approved');
                    setSelectedLeaveDetail(null);
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Approve</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
