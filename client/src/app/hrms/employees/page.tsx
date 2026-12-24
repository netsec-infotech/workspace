'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import { useModulePermission } from '@/utils/rbac';
import { getStoredEmployees, fetchEmployeesFromApi, deleteEmployee } from '@/utils/employeesStore';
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
  ChevronLeft,
  ChevronRight,
  Eye,
  Edit2,
  Trash2,
  X,
  Mail,
  Phone,
  Building,
  Briefcase,
  MapPin,
  CheckCircle2,
  Filter,
  Lock,
} from 'lucide-react';

interface EmployeeRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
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
  reportingManager: string;
  location: string;
}

const allEmployeesList: EmployeeRecord[] = [
  {
    id: '1',
    name: 'Himanshu Chavda',
    email: 'himanshu@netsecinfotech.com',
    phone: '+91 98765 43210',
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
    reportingManager: 'Rahul Patel',
    location: 'Vadodara, Gujarat',
  },
  {
    id: '2',
    name: 'Rahul Patel',
    email: 'rahul@netsecinfotech.com',
    phone: '+91 98765 43211',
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
    reportingManager: 'Himanshu Chavda',
    location: 'Vadodara, Gujarat',
  },
  {
    id: '3',
    name: 'Karan Shah',
    email: 'karan@netsecinfotech.com',
    phone: '+91 98765 43213',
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
    reportingManager: 'Himanshu Chavda',
    location: 'Vadodara, Gujarat',
  },
  {
    id: '4',
    name: 'Priya Sharma',
    email: 'priya@netsecinfotech.com',
    phone: '+91 98765 43214',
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
    reportingManager: 'Himanshu Chavda',
    location: 'Ahmedabad, Gujarat',
  },
  {
    id: '5',
    name: 'Amit Trivedi',
    email: 'amit@netsecinfotech.com',
    phone: '+91 98765 43215',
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
    reportingManager: 'Meet Joshi',
    location: 'Vadodara, Gujarat',
  },
  {
    id: '6',
    name: 'Sneha Mehta',
    email: 'sneha@netsecinfotech.com',
    phone: '+91 98765 43216',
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
    reportingManager: 'Rahul Patel',
    location: 'Vadodara, Gujarat',
  },
  {
    id: '7',
    name: 'Meet Joshi',
    email: 'meet@netsecinfotech.com',
    phone: '+91 98765 43212',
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
    reportingManager: 'Himanshu Chavda',
    location: 'Surat, Gujarat',
  },
  {
    id: '8',
    name: 'Divyesh Solanki',
    email: 'divyesh@netsecinfotech.com',
    phone: '+91 98765 43219',
    employeeId: 'NSI008',
    designation: 'Sales Executive',
    department: 'Sales & Marketing',
    workType: 'Office',
    joiningDate: '15 Jan 2024',
    status: 'On Leave',
    tags: [
      { text: 'Sales', color: 'bg-rose-50 text-rose-700' },
      { text: 'Leads', color: 'bg-amber-50 text-amber-700' },
    ],
    avatarInitials: 'DS',
    avatarBg: 'bg-amber-600',
    reportingManager: 'Himanshu Chavda',
    location: 'Vadodara, Gujarat',
  },
  {
    id: '9',
    name: 'Neha Parmar',
    email: 'neha@netsecinfotech.com',
    phone: '+91 98765 43222',
    employeeId: 'NSI009',
    designation: 'HR Specialist',
    department: 'Human Resources',
    workType: 'Office',
    joiningDate: '10 Feb 2024',
    status: 'Active',
    tags: [
      { text: 'HR', color: 'bg-pink-50 text-pink-700' },
      { text: 'Recruitment', color: 'bg-purple-50 text-purple-700' },
    ],
    avatarInitials: 'NP',
    avatarBg: 'bg-pink-600',
    reportingManager: 'Himanshu Chavda',
    location: 'Vadodara, Gujarat',
  },
  {
    id: '10',
    name: 'Rohit B.',
    email: 'rohit@netsecinfotech.com',
    phone: '+91 98765 43223',
    employeeId: 'NSI010',
    designation: 'Accounts Executive',
    department: 'Finance',
    workType: 'Office',
    joiningDate: '01 Mar 2024',
    status: 'Active',
    tags: [
      { text: 'Finance', color: 'bg-indigo-50 text-indigo-700' },
      { text: 'Invoicing', color: 'bg-blue-50 text-blue-700' },
    ],
    avatarInitials: 'RB',
    avatarBg: 'bg-indigo-600',
    reportingManager: 'Himanshu Chavda',
    location: 'Vadodara, Gujarat',
  },
  {
    id: '11',
    name: 'Aarav Patel',
    email: 'aarav@netsecinfotech.com',
    phone: '+91 98765 43217',
    employeeId: 'NSI011',
    designation: 'Full Stack Engineer',
    department: 'Development',
    workType: 'Hybrid',
    joiningDate: '15 Apr 2024',
    status: 'Active',
    tags: [
      { text: 'NodeJS', color: 'bg-emerald-50 text-emerald-700' },
      { text: 'PostgreSQL', color: 'bg-blue-50 text-blue-700' },
    ],
    avatarInitials: 'AP',
    avatarBg: 'bg-purple-600',
    reportingManager: 'Rahul Patel',
    location: 'Vadodara, Gujarat',
  },
  {
    id: '12',
    name: 'Dev Patel',
    email: 'dev@netsecinfotech.com',
    phone: '+91 98765 43218',
    employeeId: 'NSI012',
    designation: 'Junior Developer',
    department: 'Development',
    workType: 'Office',
    joiningDate: '01 Jun 2024',
    status: 'Active',
    tags: [
      { text: 'React', color: 'bg-blue-50 text-blue-700' },
      { text: 'CSS', color: 'bg-cyan-50 text-cyan-700' },
    ],
    avatarInitials: 'DP',
    avatarBg: 'bg-blue-500',
    reportingManager: 'Rahul Patel',
    location: 'Vadodara, Gujarat',
  },
];

export default function HRMSEmployeesPage() {
  const router = useRouter();
  const { create: canCreate, edit: canEdit, delete: canDelete, isViewOnly } = useModulePermission('employees');
  const [employeesList, setEmployeesList] = useState<EmployeeRecord[]>(allEmployeesList);
  const [selectedDate, setSelectedDate] = useState('Oct 05, 2026 (Mon)');

  useEffect(() => {
    let active = true;
    const stored = getStoredEmployees();
    if (stored && stored.length > 0) {
      setEmployeesList(stored as any);
    }
    fetchEmployeesFromApi().then((fresh) => {
      if (active && Array.isArray(fresh) && fresh.length > 0) {
        setEmployeesList(fresh as any);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All Departments');
  const [selectedStatus, setSelectedStatus] = useState('All Status');
  const [selectedWorkType, setSelectedWorkType] = useState('All Work Types');
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 7;

  // Modals on Same Page
  const [viewingEmployee, setViewingEmployee] = useState<EmployeeRecord | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeRecord | null>(null);
  const [employeeToDelete, setEmployeeToDelete] = useState<EmployeeRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!employeeToDelete) return;
    setIsDeleting(true);
    await deleteEmployee(employeeToDelete.id);
    const updated = employeesList.filter((e) => e.id !== employeeToDelete.id);
    setEmployeesList(updated);
    showGlobalToast(
      'Employee Deleted',
      `Employee "${employeeToDelete.name}" (${employeeToDelete.employeeId}) was deleted from the database.`,
      'success'
    );
    setIsDeleting(false);
    setEmployeeToDelete(null);
  };

  const [newEmpData, setNewEmpData] = useState({
    name: '',
    email: '',
    phone: '+91 98765 43210',
    employeeId: `NSI0${Math.floor(20 + Math.random() * 80)}`,
    designation: 'Software Engineer',
    department: 'Development',
    workType: 'Office' as 'Office' | 'Hybrid' | 'Remote',
    joiningDate: '08 Oct 2026',
    status: 'Active' as 'Active' | 'Inactive' | 'On Leave',
    reportingManager: 'Himanshu Chavda',
    location: 'Vadodara, Gujarat',
  });

  const handleCreateEmp = (e: React.FormEvent) => {
    e.preventDefault();
    const created: EmployeeRecord = {
      id: Date.now().toString(),
      ...newEmpData,
      avatarInitials: newEmpData.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      avatarBg: 'bg-blue-600',
      tags: [{ text: newEmpData.department, color: 'bg-blue-50 text-blue-700' }],
    };
    setEmployeesList([created, ...employeesList]);
    setShowAddModal(false);
    showGlobalToast('Employee Added', `Employee "${newEmpData.name}" added successfully!`, 'success');
  };

  const handleUpdateEmp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmployee) return;
    setEmployeesList((prev) =>
      prev.map((emp) => (emp.id === editingEmployee.id ? editingEmployee : emp))
    );
    setShowEditModal(false);
    showGlobalToast(
      'Employee Updated',
      `Employee "${editingEmployee.name}" details updated successfully!`,
      'success'
    );
  };

  // Filtered employees
  const filteredEmployees = useMemo(() => {
    return employeesList.filter((emp) => {
      if (selectedDepartment !== 'All Departments' && emp.department !== selectedDepartment) {
        return false;
      }
      if (selectedStatus !== 'All Status' && emp.status !== selectedStatus) {
        return false;
      }
      if (selectedWorkType !== 'All Work Types' && emp.workType !== selectedWorkType) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          emp.name.toLowerCase().includes(q) ||
          emp.email.toLowerCase().includes(q) ||
          emp.designation.toLowerCase().includes(q) ||
          emp.employeeId.toLowerCase().includes(q) ||
          emp.department.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [searchQuery, selectedDepartment, selectedStatus, selectedWorkType]);

  // Paginated records
  const totalPages = Math.ceil(filteredEmployees.length / itemsPerPage) || 1;
  const paginatedEmployees = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredEmployees.slice(start, start + itemsPerPage);
  }, [filteredEmployees, currentPage, itemsPerPage]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedEmployees(paginatedEmployees.map((e) => e.id));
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

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto font-sans">
        {/* View-Only Mode Banner */}
        {isViewOnly && (
          <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-amber-900 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>View-Only Mode: Your role has read-only permission for HRMS Employees. Adding, editing, or deleting employee records is restricted.</span>
            </div>
            <span className="self-start sm:self-auto px-2 py-0.5 rounded bg-amber-200 text-amber-900 text-[10px] font-extrabold uppercase">Read Only</span>
          </div>
        )}

        {/* Top Header & Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/hrms"
              className="w-10 h-10 flex items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back to HRMS Overview"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Employees</h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                View and manage all employees, roles, departments and employment records.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
            {/* Breadcrumb */}
            <div className="text-xs text-slate-400 font-medium hidden md:flex items-center gap-1.5 mr-2">
              <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
              <span>&gt;</span>
              <Link href="/hrms" className="hover:text-blue-600 transition-colors">HRMS</Link>
              <span>&gt;</span>
              <span className="text-blue-600 font-semibold">Employees</span>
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

            {/* Export */}
            <button
              type="button"
              onClick={() => alert('Exporting all employee data to CSV/Excel...')}
              className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold shadow-2xs flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export</span>
            </button>

            {/* Add Employee Button (Matching Service page) */}
            {isViewOnly ? (
              <span className="bg-amber-50 border border-amber-200 text-amber-800 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs select-none" title="You have View Only permissions">
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>View Only</span>
              </span>
            ) : (
              <Link
                href="/hrms/employees/new"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-sm shadow-blue-500/20 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Employee</span>
              </Link>
            )}
          </div>
        </div>

        {/* 4 KPI Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {/* 1. Total Employees */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight leading-none">24</h3>
                <p className="text-xs text-slate-500 font-medium mt-1">Total Employees</p>
              </div>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-0.5 bg-emerald-50 px-2 py-0.5 rounded-full">
                ↑ 12%
              </span>
              <span className="text-[10px] text-slate-400 mt-1 font-medium">vs last month</span>
            </div>
          </div>

          {/* 2. Present Today */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <User className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight leading-none">20</h3>
                <p className="text-xs text-slate-500 font-medium mt-1">Present Today</p>
              </div>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-0.5 bg-emerald-50 px-2 py-0.5 rounded-full">
                ↑ 5%
              </span>
              <span className="text-[10px] text-slate-400 mt-1 font-medium">vs last month</span>
            </div>
          </div>

          {/* 3. On Leave Today */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight leading-none">3</h3>
                <p className="text-xs text-slate-500 font-medium mt-1">On Leave Today</p>
              </div>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[11px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 px-2 py-0.5 rounded-full">
                ↓ 2%
              </span>
              <span className="text-[10px] text-slate-400 mt-1 font-medium">vs last month</span>
            </div>
          </div>

          {/* 4. New Joinings */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <UserPlus className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight leading-none">1</h3>
                <p className="text-xs text-slate-500 font-medium mt-1">New Joinings</p>
              </div>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-0.5 bg-emerald-50 px-2 py-0.5 rounded-full">
                ↑ 100%
              </span>
              <span className="text-[10px] text-slate-400 mt-1 font-medium">this month</span>
            </div>
          </div>
        </div>

        {/* Main Employees Section */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          {/* Header & Filter Controls */}
          <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <span>Employees Directory ({filteredEmployees.length})</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                View, filter, and manage organizational employee profiles.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search Bar */}
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search by name, email, designation..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {/* Department */}
              <div className="relative">
                <select
                  value={selectedDepartment}
                  onChange={(e) => {
                    setSelectedDepartment(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="appearance-none bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium px-3 py-1.5 pr-7 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="All Departments">All Departments</option>
                  <option value="Management">Management</option>
                  <option value="Development">Development</option>
                  <option value="Design">Design</option>
                  <option value="Business">Business</option>
                  <option value="IT / Infrastructure">IT / Infrastructure</option>
                  <option value="Quality Assurance">Quality Assurance</option>
                  <option value="Sales & Marketing">Sales & Marketing</option>
                  <option value="Human Resources">Human Resources</option>
                  <option value="Finance">Finance</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Status */}
              <div className="relative">
                <select
                  value={selectedStatus}
                  onChange={(e) => {
                    setSelectedStatus(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="appearance-none bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium px-3 py-1.5 pr-7 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="All Status">All Status</option>
                  <option value="Active">Active</option>
                  <option value="On Leave">On Leave</option>
                  <option value="Inactive">Inactive</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Work Type */}
              <div className="relative">
                <select
                  value={selectedWorkType}
                  onChange={(e) => {
                    setSelectedWorkType(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="appearance-none bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium px-3 py-1.5 pr-7 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="All Work Types">All Work Types</option>
                  <option value="Office">Office</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Remote">Remote</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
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
                        paginatedEmployees.length > 0 &&
                        selectedEmployees.length === paginatedEmployees.length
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
                {paginatedEmployees.map((emp) => {
                  const isChecked = selectedEmployees.includes(emp.id);

                  return (
                    <tr
                      key={emp.id}
                      onClick={() => router.push(`/hrms/employees/${emp.id}`)}
                      className={`hover:bg-slate-50/70 transition-colors cursor-pointer ${
                        isChecked ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td
                        className="py-3.5 px-4 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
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
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">
                          {emp.workType}
                        </span>
                      </td>

                      {/* Joining Date */}
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {emp.joiningDate}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            emp.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : emp.status === 'On Leave'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              emp.status === 'Active'
                                ? 'bg-emerald-500'
                                : emp.status === 'On Leave'
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                          />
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
                      <td
                        className="py-3.5 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Detail Button (Icon Only) */}
                          <Link
                            href={`/hrms/employees/${emp.id}`}
                            className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                            title="View Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Link>

                          {/* Edit Button */}
                          <Link
                            href={`/hrms/employees/${emp.id}/edit`}
                            className="p-1.5 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                            title="Edit Employee"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Link>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() => setEmployeeToDelete(emp)}
                            className="p-1.5 rounded-lg text-rose-600 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                            title="Delete Employee"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Footer & Pagination */}
          <div className="p-4 bg-slate-50/50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
            <span>
              Showing {(currentPage - 1) * itemsPerPage + 1} to{' '}
              {Math.min(currentPage * itemsPerPage, filteredEmployees.length)} of{' '}
              {filteredEmployees.length} employees
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`w-7 h-7 rounded-lg text-xs font-semibold transition-all ${
                    currentPage === page
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {page}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Employee Quick View Drawer / Modal */}
        {viewingEmployee && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900">
                  Employee Details
                </h3>
                <button
                  type="button"
                  onClick={() => setViewingEmployee(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Profile Card Header */}
              <div className="flex items-center gap-4">
                {viewingEmployee.avatarImg ? (
                  <img
                    src={viewingEmployee.avatarImg}
                    alt={viewingEmployee.name}
                    className="w-16 h-16 rounded-full object-cover border-2 border-white shadow-md ring-4 ring-blue-50"
                  />
                ) : (
                  <div
                    className={`w-16 h-16 rounded-full flex items-center justify-center text-white font-bold text-xl shadow-md ring-4 ring-blue-50 ${viewingEmployee.avatarBg}`}
                  >
                    {viewingEmployee.avatarInitials}
                  </div>
                )}
                <div>
                  <h4 className="text-lg font-bold text-slate-900">
                    {viewingEmployee.name}
                  </h4>
                  <p className="text-xs text-slate-500 font-medium">
                    {viewingEmployee.designation} • {viewingEmployee.department}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-blue-50 text-blue-700">
                      {viewingEmployee.employeeId}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {viewingEmployee.status}
                    </span>
                  </div>
                </div>
              </div>

              {/* Information Grid */}
              <div className="grid grid-cols-2 gap-3 text-xs pt-2">
                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">
                    Official Email
                  </span>
                  <p className="font-semibold text-slate-900 truncate mt-0.5">
                    {viewingEmployee.email}
                  </p>
                </div>

                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">
                    Phone Number
                  </span>
                  <p className="font-semibold text-slate-900 font-mono mt-0.5">
                    {viewingEmployee.phone}
                  </p>
                </div>

                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">
                    Joining Date
                  </span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {viewingEmployee.joiningDate}
                  </p>
                </div>

                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">
                    Work Location
                  </span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {viewingEmployee.location}
                  </p>
                </div>

                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">
                    Reporting Manager
                  </span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {viewingEmployee.reportingManager}
                  </p>
                </div>

                <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">
                    Work Type
                  </span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {viewingEmployee.workType}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setViewingEmployee(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingEmployee(viewingEmployee);
                    setViewingEmployee(null);
                    setShowEditModal(true);
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs"
                >
                  Edit Employee
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Add Employee Modal (On Same Page) */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Add New Employee</h3>
                    <p className="text-xs text-slate-400">Onboard employee directly onto this registry.</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAddModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateEmp} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Full Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Ankit Sharma"
                      value={newEmpData.name}
                      onChange={(e) => setNewEmpData({ ...newEmpData, name: e.target.value })}
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Email</label>
                    <input
                      type="email"
                      placeholder="ankit@netsecinfotech.com"
                      value={newEmpData.email}
                      onChange={(e) => setNewEmpData({ ...newEmpData, email: e.target.value })}
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Designation</label>
                    <input
                      type="text"
                      placeholder="e.g. Backend Lead"
                      value={newEmpData.designation}
                      onChange={(e) => setNewEmpData({ ...newEmpData, designation: e.target.value })}
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Department</label>
                    <select
                      value={newEmpData.department}
                      onChange={(e) => setNewEmpData({ ...newEmpData, department: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="Development">Development</option>
                      <option value="Design">Design</option>
                      <option value="Management">Management</option>
                      <option value="Quality Assurance">Quality Assurance</option>
                      <option value="IT / Infrastructure">IT / Infrastructure</option>
                      <option value="Sales & Marketing">Sales & Marketing</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Phone</label>
                    <input
                      type="text"
                      value={newEmpData.phone}
                      onChange={(e) => setNewEmpData({ ...newEmpData, phone: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Work Type</label>
                    <select
                      value={newEmpData.workType}
                      onChange={(e) =>
                        setNewEmpData({
                          ...newEmpData,
                          workType: e.target.value as 'Office' | 'Hybrid' | 'Remote',
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="Office">Office</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="Remote">Remote</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-medium hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 shadow-xs"
                  >
                    Create Employee
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Employee Modal (On Same Page) */}
        {showEditModal && editingEmployee && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Edit2 className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    Edit Employee: {editingEmployee.name}
                  </h3>
                </div>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleUpdateEmp} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Full Name</label>
                    <input
                      type="text"
                      value={editingEmployee.name}
                      onChange={(e) =>
                        setEditingEmployee({ ...editingEmployee, name: e.target.value })
                      }
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Email</label>
                    <input
                      type="email"
                      value={editingEmployee.email}
                      onChange={(e) =>
                        setEditingEmployee({ ...editingEmployee, email: e.target.value })
                      }
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Designation</label>
                    <input
                      type="text"
                      value={editingEmployee.designation}
                      onChange={(e) =>
                        setEditingEmployee({ ...editingEmployee, designation: e.target.value })
                      }
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Department</label>
                    <select
                      value={editingEmployee.department}
                      onChange={(e) =>
                        setEditingEmployee({ ...editingEmployee, department: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="Development">Development</option>
                      <option value="Design">Design</option>
                      <option value="Management">Management</option>
                      <option value="Quality Assurance">Quality Assurance</option>
                      <option value="IT / Infrastructure">IT / Infrastructure</option>
                      <option value="Sales & Marketing">Sales & Marketing</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Phone</label>
                    <input
                      type="text"
                      value={editingEmployee.phone}
                      onChange={(e) =>
                        setEditingEmployee({ ...editingEmployee, phone: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Status</label>
                    <select
                      value={editingEmployee.status}
                      onChange={(e) =>
                        setEditingEmployee({
                          ...editingEmployee,
                          status: e.target.value as 'Active' | 'Inactive' | 'On Leave',
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="On Leave">On Leave</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-medium hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 shadow-xs"
                  >
                    Save Employee Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {employeeToDelete && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6 stroke-[1.8]" />
              </div>
              <div className="text-center space-y-1">
                <h3 className="text-base font-bold text-slate-900">Delete Employee</h3>
                <p className="text-xs text-slate-500">
                  Are you sure you want to delete <span className="font-bold text-slate-800">{employeeToDelete.name}</span> ({employeeToDelete.employeeId})? This action will permanently remove the employee from the database and directory.
                </p>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEmployeeToDelete(null)}
                  disabled={isDeleting}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors shadow-2xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white transition-all shadow-md shadow-rose-500/20 flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {isDeleting ? 'Deleting...' : 'Delete Employee'}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
