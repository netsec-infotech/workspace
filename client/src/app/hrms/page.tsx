'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Header from '@/components/Header';
import NexusKpiCard from '@/components/NexusKpiCard';
import {
  ArrowLeft,
  Users,
  User,
  Clock,
  UserPlus,
  Calendar,
  ChevronDown,
  Plus,
  Download,
  Search,
  SlidersHorizontal,
  MoreHorizontal,
  Gift,
  PartyPopper,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Building,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Shield,
  Eye,
  Edit2,
  Trash2,
} from 'lucide-react';

interface EmployeeRecord {
  id: string;
  name: string;
  email: string;
  employeeId: string;
  designation: string;
  department: string;
  workType: 'Office' | 'Hybrid' | 'Remote';
  joiningDate: string;
  status: 'Active' | 'Inactive' | 'On Leave';
  tags: { text: string; color: string }[];
  avatarImg?: string;
  avatarInitials: string;
  avatarBg: string;
}

const employeesData: EmployeeRecord[] = [
  {
    id: '1',
    name: 'Himanshu Chavda',
    email: 'himanshu@netsecinfotech.com',
    employeeId: 'NSI001',
    designation: 'Project Manager',
    department: 'Management',
    workType: 'Office',
    joiningDate: '01 Jan 2024',
    status: 'Active',
    tags: [
      { text: 'Team Lead', color: 'bg-purple-50 text-purple-700' },
      { text: 'Management', color: 'bg-blue-50 text-blue-700' },
    ],
    avatarImg: '',
    avatarInitials: 'HC',
    avatarBg: 'bg-blue-600',
  },
  {
    id: '2',
    name: 'Rahul Patel',
    email: 'rahul@netsecinfotech.com',
    employeeId: 'NSI002',
    designation: 'Senior Developer',
    department: 'Development',
    workType: 'Hybrid',
    joiningDate: '15 Mar 2024',
    status: 'Active',
    tags: [
      { text: 'Frontend', color: 'bg-emerald-50 text-emerald-700' },
      { text: 'React', color: 'bg-blue-50 text-blue-700' },
    ],
    avatarInitials: 'RP',
    avatarBg: 'bg-blue-600',
  },
  {
    id: '3',
    name: 'Karan Shah',
    email: 'karan@netsecinfotech.com',
    employeeId: 'NSI003',
    designation: 'UI/UX Designer',
    department: 'Design',
    workType: 'Office',
    joiningDate: '10 Apr 2024',
    status: 'Active',
    tags: [
      { text: 'UI/UX', color: 'bg-amber-50 text-amber-700' },
      { text: 'Design', color: 'bg-pink-50 text-pink-700' },
    ],
    avatarInitials: 'KS',
    avatarBg: 'bg-purple-600',
  },
  {
    id: '4',
    name: 'Priya Sharma',
    email: 'priya@netsecinfotech.com',
    employeeId: 'NSI004',
    designation: 'Business Analyst',
    department: 'Business',
    workType: 'Hybrid',
    joiningDate: '05 May 2024',
    status: 'Active',
    tags: [
      { text: 'BA', color: 'bg-cyan-50 text-cyan-700' },
      { text: 'Analysis', color: 'bg-emerald-50 text-emerald-700' },
    ],
    avatarImg: '',
    avatarInitials: 'PS',
    avatarBg: 'bg-pink-600',
  },
  {
    id: '5',
    name: 'Amit Trivedi',
    email: 'amit@netsecinfotech.com',
    employeeId: 'NSI005',
    designation: 'IT Support',
    department: 'IT / Infrastructure',
    workType: 'Office',
    joiningDate: '20 Jun 2024',
    status: 'Active',
    tags: [
      { text: 'Support', color: 'bg-purple-50 text-purple-700' },
      { text: 'System', color: 'bg-blue-50 text-blue-700' },
    ],
    avatarInitials: 'AT',
    avatarBg: 'bg-blue-600',
  },
  {
    id: '6',
    name: 'Sneha Mehta',
    email: 'sneha@netsecinfotech.com',
    employeeId: 'NSI006',
    designation: 'QA Engineer',
    department: 'Quality Assurance',
    workType: 'Hybrid',
    joiningDate: '12 Aug 2024',
    status: 'Active',
    tags: [
      { text: 'Testing', color: 'bg-emerald-50 text-emerald-700' },
      { text: 'QA', color: 'bg-cyan-50 text-cyan-700' },
    ],
    avatarInitials: 'SM',
    avatarBg: 'bg-purple-600',
  },
  {
    id: '7',
    name: 'Meet Joshi',
    email: 'meet@netsecinfotech.com',
    employeeId: 'NSI007',
    designation: 'DevOps Engineer',
    department: 'IT / Infrastructure',
    workType: 'Remote',
    joiningDate: '01 Sep 2024',
    status: 'Active',
    tags: [
      { text: 'DevOps', color: 'bg-purple-50 text-purple-700' },
      { text: 'AWS', color: 'bg-amber-50 text-amber-700' },
    ],
    avatarImg: '',
    avatarInitials: 'MJ',
    avatarBg: 'bg-blue-600',
  },
];

export default function HRMSOverviewPage() {
  const [selectedDate, setSelectedDate] = useState('Oct 05, 2026 (Mon)');
  const [attendancePeriod, setAttendancePeriod] = useState('This Week');
  const [leavePeriod, setLeavePeriod] = useState('This Month');
  const [upcomingFilter, setUpcomingFilter] = useState('Next 7 Days');
  const [upcomingTab, setUpcomingTab] = useState<'Birthdays' | 'Anniversaries' | 'Leaves'>('Birthdays');

  // Filters for table
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All Departments');
  const [selectedStatus, setSelectedStatus] = useState('All Status');
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  // Filtered employees
  const filteredEmployees = useMemo(() => {
    return employeesData.filter((emp) => {
      if (selectedDepartment !== 'All Departments' && emp.department !== selectedDepartment) {
        return false;
      }
      if (selectedStatus !== 'All Status' && emp.status !== selectedStatus) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          emp.name.toLowerCase().includes(q) ||
          emp.email.toLowerCase().includes(q) ||
          emp.designation.toLowerCase().includes(q) ||
          emp.employeeId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [searchQuery, selectedDepartment, selectedStatus]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedEmployees(filteredEmployees.map((e) => e.id));
    } else {
      setSelectedEmployees([]);
    }
  };

  const handleSelectOne = (id: string) => {
    setSelectedEmployees((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-7 space-y-5 max-w-[1720px] w-full mx-auto">
        {/* Top Header & Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="w-10 h-10 flex items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">HRMS</h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Manage your people, attendance, leave, payroll and performance in one place.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
            {/* Breadcrumb */}
            <div className="text-xs text-slate-400 font-medium hidden md:flex items-center gap-1.5 mr-2">
              <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
              <span>&gt;</span>
              <span className="text-slate-500">HRMS</span>
              <span>&gt;</span>
              <span className="text-blue-600 font-semibold">Overview</span>
            </div>

            {/* Date Dropdown */}
            <div className="relative">
              <button
                type="button"
                className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold shadow-2xs hover:bg-slate-50"
              >
                <Calendar className="w-4 h-4 text-slate-500" />
                <span>{selectedDate}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </div>

            {/* Add Employee Button */}
            <Link
              href="/hrms/employees/new"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add Employee</span>
            </Link>
          </div>
        </div>

        {/* 4 KPI Metric Cards — matching global NexusKpiCard style */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <NexusKpiCard
            label="Total Employees"
            value={24}
            subtitle="↑ 12% vs last month"
            icon={Users}
            variant="plum"
            badgeLabel="Table"
            href="/hrms/employees"
          />
          <NexusKpiCard
            label="Present Today"
            value={20}
            subtitle="↑ 5% vs last month"
            icon={User}
            variant="emerald"
            badgeLabel="Table"
            href="/hrms/attendance"
          />
          <NexusKpiCard
            label="On Leave Today"
            value={3}
            subtitle="↓ 2% vs last month"
            icon={Clock}
            variant="red"
            badgeLabel="Table"
            href="/hrms/leave"
          />
          <NexusKpiCard
            label="New Joinings"
            value={1}
            subtitle="↑ 100% this month"
            icon={UserPlus}
            variant="orange"
            badgeLabel="Table"
            href="/hrms/recruitment"
          />
        </div>

        {/* Middle Row (3 Widgets: Attendance Overview, Leave Summary, Upcoming) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Widget 1: Attendance Overview (4 cols) */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                <span>Attendance Overview</span>
              </h3>
              <div className="relative">
                <button
                  type="button"
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-600"
                >
                  <span>{attendancePeriod}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>
              </div>
            </div>

            {/* Stacked Bar Chart */}
            <div className="py-4">
              <div className="relative h-44 flex items-end justify-between px-2 pt-6">
                {/* Y-axis lines */}
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none text-[10px] text-slate-300 font-mono">
                  <div className="border-b border-slate-100 w-full flex items-center justify-between">
                    <span>30</span>
                  </div>
                  <div className="border-b border-slate-100 w-full flex items-center justify-between">
                    <span>20</span>
                  </div>
                  <div className="border-b border-slate-100 w-full flex items-center justify-between">
                    <span>10</span>
                  </div>
                  <div className="border-b border-slate-100 w-full flex items-center justify-between">
                    <span>0</span>
                  </div>
                </div>

                {/* 5 Day Bars */}
                {[
                  { day: 'Mon', date: '5 Oct', present: 70, absent: 5, onLeave: 5, wfh: 5 },
                  { day: 'Tue', date: '6 Oct', present: 75, absent: 5, onLeave: 5, wfh: 5 },
                  { day: 'Wed', date: '7 Oct', present: 74, absent: 5, onLeave: 5, wfh: 5 },
                  { day: 'Thu', date: '8 Oct', present: 78, absent: 6, onLeave: 4, wfh: 5 },
                  { day: 'Fri', date: '9 Oct', present: 68, absent: 5, onLeave: 5, wfh: 6 },
                ].map((item, index) => (
                  <div key={index} className="flex flex-col items-center z-10 w-11">
                    {/* Stacked bar cylinder */}
                    <div className="w-5.5 rounded-t-md overflow-hidden flex flex-col-reverse justify-start h-32 bg-slate-100">
                      {/* Present (Green) */}
                      <div
                        className="w-full bg-emerald-500 transition-all"
                        style={{ height: `${item.present}%` }}
                        title={`Present: ${item.present}%`}
                      />
                      {/* Absent (Red) */}
                      <div
                        className="w-full bg-rose-500 transition-all"
                        style={{ height: `${item.absent}%` }}
                        title={`Absent: ${item.absent}%`}
                      />
                      {/* On Leave (Amber) */}
                      <div
                        className="w-full bg-amber-400 transition-all"
                        style={{ height: `${item.onLeave}%` }}
                        title={`On Leave: ${item.onLeave}%`}
                      />
                      {/* Work From Home (Blue) */}
                      <div
                        className="w-full bg-blue-500 transition-all"
                        style={{ height: `${item.wfh}%` }}
                        title={`WFH: ${item.wfh}%`}
                      />
                    </div>
                    <span className="text-[11px] font-bold text-slate-700 mt-2 leading-none">
                      {item.day}
                    </span>
                    <span className="text-[10px] text-slate-400 mt-0.5">{item.date}</span>
                  </div>
                ))}
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-4 border-t border-slate-100 text-[11px] font-medium text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Present
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  Absent
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  On Leave
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                  Work From Home
                </span>
              </div>
            </div>
          </div>

          {/* Widget 2: Leave Summary (4 cols) */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                <span>Leave Summary</span>
              </h3>
              <div className="relative">
                <button
                  type="button"
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-600"
                >
                  <span>{leavePeriod}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>
              </div>
            </div>

            {/* Donut Chart & Legend */}
            <div className="py-4 flex flex-col sm:flex-row items-center justify-center gap-6">
              {/* Circular Donut Diagram */}
              <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  {/* Background Circle */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    stroke="#f1f5f9"
                    strokeWidth="14"
                    fill="transparent"
                  />
                  {/* Casual Leave: 33% (Blue) */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    stroke="#3b82f6"
                    strokeWidth="14"
                    strokeDasharray="80 160"
                    strokeDashoffset="0"
                    fill="transparent"
                  />
                  {/* Sick Leave: 33% (Orange) */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    stroke="#f59e0b"
                    strokeWidth="14"
                    strokeDasharray="80 160"
                    strokeDashoffset="-80"
                    fill="transparent"
                  />
                  {/* Other: 33% (Slate/Gray) */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    stroke="#94a3b8"
                    strokeWidth="14"
                    strokeDasharray="80 160"
                    strokeDashoffset="-160"
                    fill="transparent"
                  />
                </svg>

                {/* Center Content */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-2xl font-bold text-slate-900 leading-none">3</span>
                  <span className="text-[11px] font-medium text-slate-400 mt-1">On Leave</span>
                </div>
              </div>

              {/* Legend with Counts */}
              <div className="space-y-2.5 text-xs font-medium text-slate-600 min-w-[130px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                    Casual Leave
                  </span>
                  <span className="font-bold text-slate-900 font-mono">1</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    Sick Leave
                  </span>
                  <span className="font-bold text-slate-900 font-mono">1</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                    Earned Leave
                  </span>
                  <span className="font-bold text-slate-900 font-mono">0</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                    Other
                  </span>
                  <span className="font-bold text-slate-900 font-mono">1</span>
                </div>
              </div>
            </div>
          </div>

          {/* Widget 3: Upcoming (4 cols) */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                <span>Upcoming</span>
              </h3>
              <div className="relative">
                <button
                  type="button"
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-600"
                >
                  <span>{upcomingFilter}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 my-3 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setUpcomingTab('Birthdays')}
                className={`flex-1 py-1 px-2 rounded-lg text-center transition-all ${
                  upcomingTab === 'Birthdays'
                    ? 'bg-white text-blue-600 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Birthdays
              </button>
              <button
                type="button"
                onClick={() => setUpcomingTab('Anniversaries')}
                className={`flex-1 py-1 px-2 rounded-lg text-center transition-all ${
                  upcomingTab === 'Anniversaries'
                    ? 'bg-white text-blue-600 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Work Anniversaries
              </button>
              <button
                type="button"
                onClick={() => setUpcomingTab('Leaves')}
                className={`flex-1 py-1 px-2 rounded-lg text-center transition-all ${
                  upcomingTab === 'Leaves'
                    ? 'bg-white text-blue-600 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Upcoming Leaves
              </button>
            </div>

            {/* List of items */}
            <div className="space-y-3">
              {/* Item 1 */}
              <div className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-2.5">
                  <img
                    src=""
                    alt="Priya"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200"
                  />
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 leading-tight">Priya Sharma</h4>
                    <p className="text-[10px] text-slate-400">UI/UX Designer</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono font-medium text-slate-500">07 Oct</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-50 text-pink-600">
                    Birthday
                  </span>
                  <Gift className="w-4 h-4 text-rose-500 shrink-0" />
                </div>
              </div>

              {/* Item 2 */}
              <div className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-2.5">
                  <img
                    src=""
                    alt="Rahul"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200"
                  />
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 leading-tight">Rahul Patel</h4>
                    <p className="text-[10px] text-slate-400">Senior Developer</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono font-medium text-slate-500">09 Oct</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-600">
                    Work Anniversary
                  </span>
                  <PartyPopper className="w-4 h-4 text-amber-500 shrink-0" />
                </div>
              </div>

              {/* Item 3 */}
              <div className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-2.5">
                  <img
                    src=""
                    alt="Amit"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200"
                  />
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 leading-tight">Amit Trivedi</h4>
                    <p className="text-[10px] text-slate-400">IT Support</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono font-medium text-slate-500">11 Oct</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-50 text-pink-600">
                    Birthday
                  </span>
                  <Gift className="w-4 h-4 text-rose-500 shrink-0" />
                </div>
              </div>

              {/* Item 4 */}
              <div className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-2.5">
                  <img
                    src=""
                    alt="Sneha"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200"
                  />
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 leading-tight">Sneha Mehta</h4>
                    <p className="text-[10px] text-slate-400">QA Engineer</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono font-medium text-slate-500">12 Oct</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-600">
                    Work Anniversary
                  </span>
                  <PartyPopper className="w-4 h-4 text-amber-500 shrink-0" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Section: Employees Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          {/* Table Header & Export */}
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <span>Employees</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">View and manage all employees.</p>
            </div>

            <button
              type="button"
              onClick={() => alert('Exporting employees list to CSV/Excel...')}
              className="px-3.5 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold shadow-2xs flex items-center gap-1.5 shrink-0 transition-colors self-start sm:self-auto"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export</span>
            </button>
          </div>

          {/* Filter Bar */}
          <div className="p-4 bg-slate-50/50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by name, email, designation..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Department */}
              <div className="relative">
                <select
                  value={selectedDepartment}
                  onChange={(e) => setSelectedDepartment(e.target.value)}
                  className="appearance-none bg-white border border-slate-200 text-slate-700 text-xs font-medium px-3 py-2 pr-7 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="All Departments">All Departments</option>
                  <option value="Management">Management</option>
                  <option value="Development">Development</option>
                  <option value="Design">Design</option>
                  <option value="Business">Business</option>
                  <option value="IT / Infrastructure">IT / Infrastructure</option>
                  <option value="Quality Assurance">Quality Assurance</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Status */}
              <div className="relative">
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="appearance-none bg-white border border-slate-200 text-slate-700 text-xs font-medium px-3 py-2 pr-7 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="All Status">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="On Leave">On Leave</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Filter button */}
              <button
                type="button"
                className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                <span>Filter</span>
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        filteredEmployees.length > 0 &&
                        selectedEmployees.length === filteredEmployees.length
                      }
                      onChange={handleSelectAll}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Employee ID</th>
                  <th className="py-3 px-4">Designation</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Work Type</th>
                  <th className="py-3 px-4">Joining Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Tags</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployees.map((emp) => {
                  const isChecked = selectedEmployees.includes(emp.id);

                  return (
                    <tr
                      key={emp.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isChecked ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3.5 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleSelectOne(emp.id)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                      </td>

                      {/* Employee (Avatar + Name + Email) */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          {emp.avatarImg ? (
                            <img
                              src={emp.avatarImg}
                              alt={emp.name}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 ${emp.avatarBg}`}
                            >
                              {emp.avatarInitials}
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-slate-900 leading-tight">
                              {emp.name}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {emp.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Employee ID */}
                      <td className="py-3.5 px-4 font-mono font-medium text-slate-600 text-[11px]">
                        {emp.employeeId}
                      </td>

                      {/* Designation */}
                      <td className="py-3.5 px-4 font-medium text-slate-800">
                        {emp.designation}
                      </td>

                      {/* Department */}
                      <td className="py-3.5 px-4 text-slate-600">
                        {emp.department}
                      </td>

                      {/* Work Type */}
                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {emp.workType}
                      </td>

                      {/* Joining Date */}
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {emp.joiningDate}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {emp.status}
                        </span>
                      </td>

                      {/* Tags */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {emp.tags.map((tag, i) => (
                            <span
                              key={i}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${tag.color}`}
                            >
                              {tag.text}
                            </span>
                          ))}
                        </div>
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
                          title="Actions"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Footer & Pagination */}
          <div className="p-4 bg-slate-50/50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
            <span>Showing 1 to 7 of 24 employees</span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 disabled:opacity-50"
                disabled
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                className="w-7 h-7 rounded-lg bg-blue-600 text-white font-bold text-xs"
              >
                1
              </button>
              <button
                type="button"
                className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-medium text-xs"
              >
                2
              </button>
              <button
                type="button"
                className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-medium text-xs"
              >
                3
              </button>
              <button
                type="button"
                className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-medium text-xs"
              >
                4
              </button>
              <button
                type="button"
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
