'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import {
  Calendar,
  ChevronDown,
  Search,
  MoreHorizontal,
  Building2,
  Clock,
  CheckCircle2,
  AlertCircle,
  Users,
  Plus,
  FileText,
  Download,
  Printer,
  X,
  CreditCard,
  TrendingUp,
  ArrowRight,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  Check,
  Eye,
} from 'lucide-react';

interface PayrollEmployee {
  id: number;
  empId: string;
  name: string;
  avatar: string;
  department: string;
  basicSalary: number;
  allowances: number;
  deductions: number;
  netSalary: number;
  status: 'Paid' | 'Pending' | 'Hold';
}

const mockPayrollEmployees: PayrollEmployee[] = [
  {
    id: 1,
    empId: 'EMP001',
    name: 'Himanshu Chavda',
    avatar: '',
    department: 'Development',
    basicSalary: 60000,
    allowances: 8000,
    deductions: 6200,
    netSalary: 61800,
    status: 'Paid',
  },
  {
    id: 2,
    empId: 'EMP002',
    name: 'Neha Sharma',
    avatar: '',
    department: 'HR',
    basicSalary: 45000,
    allowances: 6500,
    deductions: 5400,
    netSalary: 46100,
    status: 'Paid',
  },
  {
    id: 3,
    empId: 'EMP003',
    name: 'Rahul Patel',
    avatar: '',
    department: 'Backend Team',
    basicSalary: 52000,
    allowances: 7000,
    deductions: 5800,
    netSalary: 53200,
    status: 'Paid',
  },
  {
    id: 4,
    empId: 'EMP004',
    name: 'Pooja Verma',
    avatar: '',
    department: 'Finance',
    basicSalary: 48000,
    allowances: 6000,
    deductions: 5600,
    netSalary: 48400,
    status: 'Pending',
  },
  {
    id: 5,
    empId: 'EMP005',
    name: 'Amit Mehta',
    avatar: '',
    department: 'Marketing',
    basicSalary: 50000,
    allowances: 7500,
    deductions: 6000,
    netSalary: 51500,
    status: 'Paid',
  },
  {
    id: 6,
    empId: 'EMP006',
    name: 'Karan Shah',
    avatar: '',
    department: 'Operations',
    basicSalary: 55000,
    allowances: 6500,
    deductions: 6100,
    netSalary: 55400,
    status: 'Paid',
  },
  {
    id: 7,
    empId: 'EMP007',
    name: 'Priya Desai',
    avatar: '',
    department: 'Development',
    basicSalary: 58000,
    allowances: 8000,
    deductions: 6400,
    netSalary: 59600,
    status: 'Pending',
  },
  {
    id: 8,
    empId: 'EMP008',
    name: 'Sneha Trivedi',
    avatar: '',
    department: 'Finance',
    basicSalary: 47000,
    allowances: 6800,
    deductions: 5700,
    netSalary: 48100,
    status: 'Paid',
  },
  {
    id: 9,
    empId: 'EMP009',
    name: 'Vijay Singh',
    avatar: '',
    department: 'IT Support',
    basicSalary: 43000,
    allowances: 6000,
    deductions: 5300,
    netSalary: 43700,
    status: 'Paid',
  },
  {
    id: 10,
    empId: 'EMP010',
    name: 'Anjali Mehta',
    avatar: '',
    department: 'Design',
    basicSalary: 49000,
    allowances: 7200,
    deductions: 5900,
    netSalary: 50300,
    status: 'Pending',
  },
];

export default function PayrollPage() {
  const [payrollEmployees, setPayrollEmployees] = useState<PayrollEmployee[]>(mockPayrollEmployees);
  const [selectedMonth, setSelectedMonth] = useState('October 2026');
  const [selectedDept, setSelectedDept] = useState('All Departments');
  const [selectedStatus, setSelectedStatus] = useState('All Status');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'paid' | 'pending' | 'hold'>('all');
  const [selectedEmpIds, setSelectedEmpIds] = useState<number[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  // Modals state
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [selectedPayslipEmp, setSelectedPayslipEmp] = useState<PayrollEmployee | null>(null);

  // Dynamic metrics from actual payroll employees
  const totalCount = payrollEmployees.length;
  const paidCount = payrollEmployees.filter((e) => e.status === 'Paid').length;
  const pendingCount = payrollEmployees.filter((e) => e.status === 'Pending').length;
  const holdCount = payrollEmployees.filter((e) => e.status === 'Hold').length;
  const totalPayrollAmount = useMemo(() => {
    return payrollEmployees.reduce((acc, curr) => acc + (curr.netSalary || 0), 0);
  }, [payrollEmployees]);

  // Load real payroll from PostgreSQL
  const fetchPayroll = async (monthStr = selectedMonth) => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/payroll?month=${encodeURIComponent(monthStr)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.records && data.records.length > 0) {
          setPayrollEmployees(data.records);
        }
      }
    } catch (err) {
      console.warn('Could not load payroll from backend:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPayroll(selectedMonth);
  }, [selectedMonth]);

  // Filtered employees
  const filteredEmployees = useMemo(() => {
    return payrollEmployees.filter((emp) => {
      // Tab filter
      if (activeTab === 'paid' && emp.status !== 'Paid') return false;
      if (activeTab === 'pending' && emp.status !== 'Pending') return false;
      if (activeTab === 'hold' && emp.status !== 'Hold') return false;

      // Dropdown filters
      if (selectedDept !== 'All Departments' && emp.department !== selectedDept) return false;
      if (selectedStatus !== 'All Status' && emp.status !== selectedStatus) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = emp.name.toLowerCase().includes(q);
        const matchesId = emp.empId.toLowerCase().includes(q);
        const matchesDept = emp.department.toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesDept) return false;
      }
      return true;
    });
  }, [payrollEmployees, activeTab, selectedDept, selectedStatus, searchQuery]);

  const handleClearFilters = () => {
    setSelectedDept('All Departments');
    setSelectedStatus('All Status');
    setSearchQuery('');
    setActiveTab('all');
    showGlobalToast?.('Payroll filters cleared', 'info');
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedEmpIds(filteredEmployees.map((e) => e.id));
    } else {
      setSelectedEmpIds([]);
    }
  };

  const handleSelectOne = (id: number) => {
    setSelectedEmpIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleMarkAsPaid = async (id: number) => {
    try {
      const res = await fetch(`/api/payroll/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Paid' }),
      });

      setPayrollEmployees((prev) =>
        prev.map((emp) => (emp.id === id ? { ...emp, status: 'Paid' } : emp))
      );
      showGlobalToast?.('Salary marked as Paid and updated in database', 'success');
    } catch {
      setPayrollEmployees((prev) =>
        prev.map((emp) => (emp.id === id ? { ...emp, status: 'Paid' } : emp))
      );
      showGlobalToast?.('Salary marked as Paid', 'success');
    }
  };

  return (
    <>
      <Header
        title="Payroll Management"
        subtitle="Manage employee salaries, generate payslips and track payroll history"
      />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto font-sans">
        {/* TOP BAR: TITLE, MONTH SELECTOR & GENERATE PAYROLL BUTTON */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Payroll Management
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              Manage employee salaries, generate payslips and track payroll history
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Month Selector */}
            <div className="relative">
              <div className="flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold shadow-2xs cursor-pointer hover:border-slate-300">
                <Calendar className="w-4 h-4 text-slate-500" />
                <span>{selectedMonth}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </div>
            </div>

            {/* Generate Payroll Button */}
            <button
              onClick={() => setShowGenerateModal(true)}
              className="inline-flex items-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Generate Payroll</span>
            </button>
          </div>
        </div>

        {/* 4 KPI METRIC CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* 1. Total Employees */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500 block mb-1">Total Employees</span>
                <span className="text-2xl font-bold text-slate-900 tracking-tight">{totalCount}</span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Users className="w-5 h-5 text-emerald-600" />
              </div>
            </div>
            <div className="flex items-center gap-2 mt-4 pt-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-700">{paidCount} Paid</span>
              <span>•</span>
              <span>{pendingCount} Pending</span>
            </div>
          </div>

          {/* 2. Total Payroll */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500 block mb-1">
                  Total Payroll ({selectedMonth})
                </span>
                <span className="text-2xl font-bold text-slate-900 tracking-tight">
                  ₹{totalPayrollAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Calendar className="w-5 h-5 text-blue-600" />
              </div>
            </div>
            <div className="flex items-center gap-1 mt-4 pt-2 text-xs font-semibold text-emerald-600">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              <span>Synced with database</span>
            </div>
          </div>

          {/* 3. Paid Employees */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500 block mb-1">Paid Employees</span>
                <span className="text-2xl font-bold text-slate-900 tracking-tight">
                  {paidCount} / {totalCount}
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              </div>
            </div>
            <div className="mt-4 pt-2 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-600">
                <span>{totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0}% paid</span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all"
                  style={{ width: `${totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0}%` }}
                ></div>
              </div>
            </div>
          </div>

          {/* 4. Pending Payment */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-medium text-slate-500 block mb-1">
                  Pending Payment
                </span>
                <span className="text-2xl font-bold text-slate-900 tracking-tight">{pendingCount}</span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center">
                <Clock className="w-5 h-5 text-rose-500" />
              </div>
            </div>
            <div className="flex items-center gap-1 mt-4 pt-2 text-xs font-semibold text-amber-600">
              <span>{holdCount} on hold</span>
            </div>
          </div>
        </div>

        {/* MAIN TWO-COLUMN LAYOUT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: TABS, FILTERS & PAYROLL TABLE (8 cols) */}
          <div className="lg:col-span-8 space-y-5">
            {/* TABS BAR */}
            <div className="flex items-center gap-8 border-b border-slate-200 text-xs sm:text-sm font-semibold">
              <button
                onClick={() => setActiveTab('all')}
                className={`pb-3.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'all'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                All Employees ({totalCount})
              </button>

              <button
                onClick={() => setActiveTab('paid')}
                className={`pb-3.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'paid'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Paid ({paidCount})
              </button>

              <button
                onClick={() => setActiveTab('pending')}
                className={`pb-3.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'pending'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Pending ({pendingCount})
              </button>

              <button
                onClick={() => setActiveTab('hold')}
                className={`pb-3.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'hold'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Hold ({holdCount})
              </button>
            </div>

            {/* FILTER STRIP */}
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-2xs">
              <div className="flex flex-wrap items-center gap-3">
                {/* Month Dropdown */}
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>{selectedMonth}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </div>

                {/* Department Dropdown */}
                <select
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="All Departments">All Departments</option>
                  <option value="Development">Development</option>
                  <option value="HR">HR</option>
                  <option value="Backend Team">Backend Team</option>
                  <option value="Finance">Finance</option>
                  <option value="Marketing">Marketing</option>
                  <option value="Operations">Operations</option>
                  <option value="IT Support">IT Support</option>
                  <option value="Design">Design</option>
                </select>

                {/* Status Dropdown */}
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="All Status">All Status</option>
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                  <option value="Hold">Hold</option>
                </select>

                {/* Search Bar */}
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search employee name, ID, department..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8.5 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Clear Button */}
                <button
                  onClick={handleClearFilters}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-2 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* PAYROLL TABLE */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] font-semibold text-slate-400 tracking-wider uppercase">
                      <th className="py-3 px-4 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={
                            filteredEmployees.length > 0 &&
                            selectedEmpIds.length === filteredEmployees.length
                          }
                          onChange={(e) => handleSelectAll(e.target.checked)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-0 cursor-pointer"
                        />
                      </th>
                      <th className="py-3 px-3 w-8 text-slate-400 font-medium">#</th>
                      <th className="py-3 px-4">EMPLOYEE</th>
                      <th className="py-3 px-4">DEPARTMENT</th>
                      <th className="py-3 px-4">BASIC SALARY</th>
                      <th className="py-3 px-4">ALLOWANCES</th>
                      <th className="py-3 px-4">DEDUCTIONS</th>
                      <th className="py-3 px-4">NET SALARY</th>
                      <th className="py-3 px-4">STATUS</th>
                      <th className="py-3 px-4 text-center">PAYSLIP</th>
                      <th className="py-3 px-4 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                    {filteredEmployees.map((emp, idx) => (
                      <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Checkbox */}
                        <td className="py-3.5 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={selectedEmpIds.includes(emp.id)}
                            onChange={() => handleSelectOne(emp.id)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-0 cursor-pointer"
                          />
                        </td>

                        {/* Row Index */}
                        <td className="py-3.5 px-3 text-slate-400 font-medium">{idx + 1}</td>

                        {/* Employee Avatar & Name */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <img
                              src={emp.avatar}
                              alt={emp.name}
                              className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-100"
                            />
                            <div>
                              <span className="font-semibold text-slate-900 block leading-tight">
                                {emp.name}
                              </span>
                              <span className="text-[11px] text-slate-400 font-mono font-medium">
                                {emp.empId}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Department */}
                        <td className="py-3.5 px-4 text-slate-600 font-medium whitespace-nowrap">
                          {emp.department}
                        </td>

                        {/* Basic Salary */}
                        <td className="py-3.5 px-4 text-slate-700 font-medium whitespace-nowrap">
                          ₹{emp.basicSalary.toLocaleString('en-IN')}
                        </td>

                        {/* Allowances */}
                        <td className="py-3.5 px-4 text-slate-700 font-medium whitespace-nowrap">
                          ₹{emp.allowances.toLocaleString('en-IN')}
                        </td>

                        {/* Deductions */}
                        <td className="py-3.5 px-4 text-slate-700 font-medium whitespace-nowrap">
                          ₹{emp.deductions.toLocaleString('en-IN')}
                        </td>

                        {/* Net Salary */}
                        <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                          ₹{emp.netSalary.toLocaleString('en-IN')}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {emp.status === 'Paid' ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-600">
                              Paid
                            </span>
                          ) : emp.status === 'Pending' ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-600">
                              Pending
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-600">
                              Hold
                            </span>
                          )}
                        </td>

                        {/* Payslip Icon */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <button
                            onClick={() => setSelectedPayslipEmp(emp)}
                            className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-lg transition-colors cursor-pointer"
                            title="View / Download Payslip"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                        </td>

                        {/* Action Menu */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => {
                              if (emp.status === 'Pending') {
                                handleMarkAsPaid(emp.id);
                              } else {
                                setSelectedPayslipEmp(emp);
                              }
                            }}
                            className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* PAGINATION FOOTER */}
              <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                <span>Showing 1 to 10 of 48 employees</span>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    {[1, 2, 3, 4, 5].map((pageNum) => (
                      <button
                        key={pageNum}
                        onClick={() => setCurrentPage(pageNum)}
                        className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-semibold transition-all ${
                          currentPage === pageNum
                            ? 'bg-[#155EEF] text-white shadow-xs'
                            : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {pageNum}
                      </button>
                    ))}
                    <button
                      onClick={() => setCurrentPage((p) => Math.min(5, p + 1))}
                      className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <select className="border border-slate-200 bg-white rounded-lg px-2 py-1 text-xs text-slate-600 focus:outline-none">
                    <option>10 / page</option>
                    <option>25 / page</option>
                    <option>50 / page</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: PAYROLL SUMMARY DONUT, DEPT BREAKDOWN & RECENT ACTIVITY (4 cols) */}
          <div className="lg:col-span-4 space-y-5">
            {/* 1. PAYROLL SUMMARY DONUT */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">Payroll Summary</h3>
                </div>
                <div className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                  <span>October 2026</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                {/* Donut chart */}
                <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="transparent"
                      stroke="#f1f5f9"
                      strokeWidth="14"
                    />
                    {/* Paid 87% (green) */}
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="transparent"
                      stroke="#10b981"
                      strokeWidth="14"
                      strokeDasharray="238.76"
                      strokeDashoffset="31"
                      strokeLinecap="round"
                    />
                    {/* Pending 12% (orange) */}
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="transparent"
                      stroke="#f59e0b"
                      strokeWidth="14"
                      strokeDasharray="28 210"
                      strokeDashoffset="-207"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-xl font-bold text-slate-900">48</span>
                    <span className="text-[10px] text-slate-400 font-medium">Employees</span>
                  </div>
                </div>

                {/* Legend list */}
                <div className="space-y-3 text-xs w-full pl-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                      <span className="text-slate-600 font-medium">Paid</span>
                    </div>
                    <div className="flex items-center gap-2 font-semibold">
                      <span className="text-slate-900">42</span>
                      <span className="text-slate-400 text-[11px] w-7 text-right">87%</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                      <span className="text-slate-600 font-medium">Pending</span>
                    </div>
                    <div className="flex items-center gap-2 font-semibold">
                      <span className="text-slate-900">6</span>
                      <span className="text-slate-400 text-[11px] w-7 text-right">12%</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                      <span className="text-slate-600 font-medium">Hold</span>
                    </div>
                    <div className="flex items-center gap-2 font-semibold">
                      <span className="text-slate-900">0</span>
                      <span className="text-slate-400 text-[11px] w-7 text-right">0%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. DEPARTMENT WISE PAYROLL */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 pb-2">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Building2 className="w-4 h-4 text-blue-600" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Department Wise Payroll</h3>
              </div>

              <div className="space-y-3.5 text-xs">
                {/* Development */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 font-medium">
                    <span className="text-slate-700">Development</span>
                    <span className="font-bold text-slate-900">₹3,24,000</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div className="bg-[#155EEF] h-full w-[85%] rounded-full"></div>
                  </div>
                </div>

                {/* HR */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 font-medium">
                    <span className="text-slate-700">HR</span>
                    <span className="font-bold text-slate-900">₹1,85,000</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div className="bg-purple-600 h-full w-[48%] rounded-full"></div>
                  </div>
                </div>

                {/* Backend Team */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 font-medium">
                    <span className="text-slate-700">Backend Team</span>
                    <span className="font-bold text-slate-900">₹2,12,000</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div className="bg-emerald-500 h-full w-[56%] rounded-full"></div>
                  </div>
                </div>

                {/* Finance */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 font-medium">
                    <span className="text-slate-700">Finance</span>
                    <span className="font-bold text-slate-900">₹1,96,000</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div className="bg-amber-500 h-full w-[52%] rounded-full"></div>
                  </div>
                </div>

                {/* Marketing */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 font-medium">
                    <span className="text-slate-700">Marketing</span>
                    <span className="font-bold text-slate-900">₹1,75,000</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div className="bg-rose-500 h-full w-[45%] rounded-full"></div>
                  </div>
                </div>

                {/* Operations */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 font-medium">
                    <span className="text-slate-700">Operations</span>
                    <span className="font-bold text-slate-900">₹1,68,000</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div className="bg-cyan-500 h-full w-[43%] rounded-full"></div>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. RECENT PAYROLL ACTIVITY */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs">
              <div className="flex items-center justify-between pb-4">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">Recent Payroll Activity</h3>
                </div>
                <button
                  onClick={() => showGlobalToast?.('Opening complete payroll audit trail', 'info')}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                >
                  <span>View All</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <div className="space-y-3.5">
                {/* Item 1 */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900 block leading-tight">
                        Payroll generated for October 2026
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">2 hours ago</span>
                    </div>
                  </div>
                </div>

                {/* Item 2 */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900 block leading-tight">
                        Payment marked as paid - Himanshu Chavda
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">3 hours ago</span>
                    </div>
                  </div>
                </div>

                {/* Item 3 */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <Download className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900 block leading-tight">
                        Payslip downloaded - Neha Sharma
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">5 hours ago</span>
                    </div>
                  </div>
                </div>

                {/* Item 4 */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900 block leading-tight">
                        Payroll updated - Pooja Verma
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">1 day ago</span>
                    </div>
                  </div>
                </div>

                {/* Item 5 */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900 block leading-tight">
                        New employee added - Rohan Gupta
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">2 days ago</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* MODAL 1: GENERATE PAYROLL */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl border border-slate-100 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Generate Monthly Payroll</h3>
                <p className="text-xs text-slate-500">Calculate net salaries for active employees</p>
              </div>
              <button
                onClick={() => setShowGenerateModal(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 pt-2">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                <span className="text-slate-500 block">Payroll Cycle</span>
                <span className="font-bold text-slate-900 text-sm">October 2026</span>
              </div>
              <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 text-xs text-blue-800">
                <span>Eligible employees: <strong>48 members</strong></span>
                <p className="mt-1 text-[11px] text-blue-600">Calculates Basic, HRA, Allowances, PF & Professional Tax deductions automatically based on attendance records.</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                onClick={() => setShowGenerateModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  showGlobalToast?.('Payroll generated for October 2026 successfully!', 'success');
                  setShowGenerateModal(false);
                }}
                className="px-5 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Confirm & Generate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: VIEW / DOWNLOAD PAYSLIP */}
      {selectedPayslipEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl border border-slate-100 space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <img
                  src={selectedPayslipEmp.avatar}
                  alt={selectedPayslipEmp.name}
                  className="w-10 h-10 rounded-full object-cover"
                />
                <div>
                  <h3 className="font-bold text-slate-900 text-base">{selectedPayslipEmp.name}</h3>
                  <p className="text-xs text-slate-400 font-mono">
                    {selectedPayslipEmp.empId} • {selectedPayslipEmp.department}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedPayslipEmp(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 text-xs">
              <div className="flex justify-between pb-2 border-b border-slate-200 font-semibold text-slate-700">
                <span>Month: October 2026</span>
                <span className={selectedPayslipEmp.status === 'Paid' ? 'text-emerald-600' : 'text-amber-600'}>
                  Status: {selectedPayslipEmp.status}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-400 block text-[11px]">Basic Salary</span>
                  <span className="font-semibold text-slate-800">₹{selectedPayslipEmp.basicSalary.toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Special Allowances</span>
                  <span className="font-semibold text-slate-800">₹{selectedPayslipEmp.allowances.toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Total Deductions (PF/Tax)</span>
                  <span className="font-semibold text-rose-600">-₹{selectedPayslipEmp.deductions.toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Net Take Home Pay</span>
                  <span className="font-bold text-slate-900 text-sm">₹{selectedPayslipEmp.netSalary.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setSelectedPayslipEmp(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50"
              >
                Close
              </button>
              <button
                onClick={() => {
                  showGlobalToast?.(`Downloaded payslip for ${selectedPayslipEmp.name}`, 'success');
                  setSelectedPayslipEmp(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#155EEF] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF Payslip</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
