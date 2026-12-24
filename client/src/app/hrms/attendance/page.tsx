'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Header, { showGlobalToast } from '@/components/Header';
import {
  Calendar as CalendarIcon,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  Coffee,
  Laptop,
  MapPin,
  FileText,
  Briefcase,
  LogOut,
  Home,
  Users,
  Search,
  Filter,
  Download,
  Plus,
  Edit2,
  X,
  Check,
  Building,
  UserCheck,
  TrendingUp,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';

interface OrgAttendanceRecord {
  id: number;
  empId: string;
  name: string;
  avatar: string;
  designation: string;
  department: string;
  role: string;
  checkIn: string;
  checkOut: string;
  workingHours: string;
  status: 'Present' | 'Late' | 'Absent' | 'On Leave' | string;
  location: string;
  notes?: string;
  date: string;
}

interface PersonalStats {
  total_working_days: number;
  total_possible_days: number;
  working_days_percent: number;
  present_days: number;
  present_percent: number;
  late_days: number;
  late_percent: number;
  absent_days: number;
  absent_percent: number;
  on_leave: number;
  leave_percent: number;
}

export default function AttendancePage() {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [viewMode, setViewMode] = useState<'organization' | 'personal'>('organization');

  // Admin / Organization Attendance State
  const [selectedDate, setSelectedDate] = useState('2026-10-30');
  const [selectedDept, setSelectedDept] = useState('All Departments');
  const [selectedStatus, setSelectedStatus] = useState('All Status');
  const [searchQuery, setSearchQuery] = useState('');
  const [orgRecords, setOrgRecords] = useState<OrgAttendanceRecord[]>([]);
  const [orgStats, setOrgStats] = useState({
    totalEmployees: 19,
    presentCount: 15,
    lateCount: 2,
    absentCount: 0,
    onLeaveCount: 2,
    attendanceRate: 89,
  });
  const [isOrgLoading, setIsOrgLoading] = useState(true);

  // Manual Adjustment Modal State
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustEmpId, setAdjustEmpId] = useState('');
  const [adjustDate, setAdjustDate] = useState('2026-10-30');
  const [adjustCheckIn, setAdjustCheckIn] = useState('09:00 AM');
  const [adjustCheckOut, setAdjustCheckOut] = useState('06:00 PM');
  const [adjustStatus, setAdjustStatus] = useState('Present');
  const [adjustLocation, setAdjustLocation] = useState('Office');
  const [adjustNotes, setAdjustNotes] = useState('');
  const [isSubmittingAdjust, setIsSubmittingAdjust] = useState(false);

  // Personal Attendance State (Employee View)
  const [personalStats, setPersonalStats] = useState<PersonalStats>({
    total_working_days: 22,
    total_possible_days: 26,
    working_days_percent: 85,
    present_days: 20,
    present_percent: 85,
    late_days: 2,
    late_percent: 8,
    absent_days: 1,
    absent_percent: 4,
    on_leave: 3,
    leave_percent: 12,
  });
  const [employeeInfo, setEmployeeInfo] = useState<any>({
    name: 'Himanshu Chavda',
    employee_id: 'EMP001',
    designation: 'Full Stack Developer',
    department: 'Development',
    location: 'Office (Vadodara)',
    status: 'Active',
  });
  const [calendarMap, setCalendarMap] = useState<Record<number, any>>({});
  const [trendData, setTrendData] = useState<any[]>([]);
  const [recentLogs, setRecentLogs] = useState<any[]>([]);
  const [leaveBalances, setLeaveBalances] = useState<any[]>([
    { name: 'Casual Leave', used: 6, total: 12, color: '#2563eb' },
    { name: 'Sick Leave', used: 4, total: 8, color: '#0d9488' },
    { name: 'Earned Leave', used: 10, total: 18, color: '#f97316' },
    { name: 'Comp Off', used: 2, total: 6, color: '#8b5cf6' },
  ]);
  const [todayRecord, setTodayRecord] = useState({
    check_in: '09:02 AM',
    check_out: '06:15 PM',
    work_hours: '9h 13m',
    break_time: '45m',
    location: 'Office (Vadodara)',
  });
  const [isCheckingIn, setIsCheckingIn] = useState(false);

  // Detect user role & initial view mode
  useEffect(() => {
    try {
      const stored = localStorage.getItem('netsec_user');
      if (stored) {
        const u = JSON.parse(stored);
        setCurrentUser(u);
        const role = (u.role || '').toLowerCase();
        if (role === 'employee' || role === 'client') {
          setViewMode('personal');
        } else {
          setViewMode('organization');
        }
      } else {
        setViewMode('organization');
      }
    } catch {
      setViewMode('organization');
    }
  }, []);

  // Fetch Organization Attendance
  const fetchOrganizationAttendance = async (dateStr = selectedDate) => {
    setIsOrgLoading(true);
    try {
      const res = await fetch(`/api/attendance/organization?date=${dateStr}`);
      if (res.ok) {
        const data = await res.json();
        setOrgRecords(data.records || []);
        if (data.stats) {
          setOrgStats(data.stats);
        }
      }
    } catch (err) {
      console.error('Error fetching org attendance:', err);
    } finally {
      setIsOrgLoading(false);
    }
  };

  // Fetch Personal Attendance
  const fetchPersonalAttendance = async () => {
    try {
      const empId = currentUser?.employee_id || 'EMP001';
      const res = await fetch(`/api/attendance?employee_id=${empId}&month=5&year=2024&date=2024-05-16`);
      if (res.ok) {
        const data = await res.json();
        if (data.employee) setEmployeeInfo(data.employee);
        if (data.stats) setPersonalStats(data.stats);
        if (data.calendar_days) setCalendarMap(data.calendar_days);
        if (data.trend_data) setTrendData(data.trend_data);
        if (data.recent_logs) setRecentLogs(data.recent_logs);
        if (data.leave_balances) setLeaveBalances(data.leave_balances);
        if (data.today_record) setTodayRecord(data.today_record);
      }
    } catch (err) {
      console.error('Error fetching personal attendance:', err);
    }
  };

  useEffect(() => {
    fetchOrganizationAttendance(selectedDate);
    fetchPersonalAttendance();
  }, [selectedDate, currentUser]);

  // Filtered Org Records
  const filteredOrgRecords = useMemo(() => {
    return orgRecords.filter((rec) => {
      if (selectedDept !== 'All Departments' && rec.department !== selectedDept) return false;
      if (selectedStatus !== 'All Status') {
        if (rec.status.toLowerCase() !== selectedStatus.toLowerCase()) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return rec.name.toLowerCase().includes(q) || rec.empId.toLowerCase().includes(q);
      }
      return true;
    });
  }, [orgRecords, selectedDept, selectedStatus, searchQuery]);

  // Handle Date Navigation
  const handleShiftDate = (days: number) => {
    const current = new Date(selectedDate);
    current.setDate(current.getDate() + days);
    const newDateStr = current.toISOString().split('T')[0];
    setSelectedDate(newDateStr);
  };

  // Handle CSV Export
  const handleExportCSV = () => {
    if (filteredOrgRecords.length === 0) {
      showGlobalToast('No Data', 'No attendance records to export.', 'info');
      return;
    }
    const headers = ['Employee ID', 'Name', 'Department', 'Designation', 'Check In', 'Check Out', 'Work Hours', 'Status', 'Location', 'Date'];
    const rows = filteredOrgRecords.map((r) => [
      r.empId,
      `"${r.name}"`,
      `"${r.department}"`,
      `"${r.designation}"`,
      r.checkIn,
      r.checkOut,
      r.workingHours,
      r.status,
      r.location,
      r.date,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `NetSec_Attendance_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showGlobalToast('Export Complete', `Attendance report for ${selectedDate} downloaded.`, 'success');
  };

  // Handle Manual Attendance Submit
  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustEmpId) {
      showGlobalToast('Validation Error', 'Please select an employee.', 'error');
      return;
    }
    setIsSubmittingAdjust(true);
    try {
      const res = await fetch('/api/attendance/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: adjustEmpId,
          date: adjustDate,
          check_in: adjustCheckIn,
          check_out: adjustCheckOut,
          status: adjustStatus,
          location: adjustLocation,
          notes: adjustNotes,
        }),
      });

      if (res.ok) {
        showGlobalToast('Attendance Updated', `Record for employee ${adjustEmpId} updated in PostgreSQL.`, 'success');
        setIsAdjustModalOpen(false);
        fetchOrganizationAttendance(selectedDate);
      } else {
        throw new Error('Failed to update attendance record');
      }
    } catch (err: any) {
      showGlobalToast('Save Error', err.message || 'Could not update record', 'error');
    } finally {
      setIsSubmittingAdjust(false);
    }
  };

  // Personal Punch In
  const handlePunchIn = async () => {
    setIsCheckingIn(true);
    try {
      const empId = currentUser?.employee_id || 'EMP001';
      const nowStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      const res = await fetch('/api/attendance/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: empId,
          date: new Date().toISOString().split('T')[0],
          time: nowStr,
          location: 'Office (Vadodara)',
        }),
      });
      if (res.ok) {
        setTodayRecord((prev) => ({ ...prev, check_in: nowStr, status: 'Present' }));
        showGlobalToast('Punched In', `Check-in recorded at ${nowStr}`, 'success');
        fetchPersonalAttendance();
      }
    } catch {
      showGlobalToast('Punch Error', 'Failed to register check-in', 'error');
    } finally {
      setIsCheckingIn(false);
    }
  };

  // Personal Punch Out
  const handlePunchOut = async () => {
    setIsCheckingIn(true);
    try {
      const empId = currentUser?.employee_id || 'EMP001';
      const nowStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      const res = await fetch('/api/attendance/check-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: empId,
          date: new Date().toISOString().split('T')[0],
          time: nowStr,
        }),
      });
      if (res.ok) {
        setTodayRecord((prev) => ({ ...prev, check_out: nowStr }));
        showGlobalToast('Punched Out', `Check-out recorded at ${nowStr}`, 'success');
        fetchPersonalAttendance();
      }
    } catch {
      showGlobalToast('Punch Error', 'Failed to register check-out', 'error');
    } finally {
      setIsCheckingIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAFF] flex flex-col font-sans select-none">
      <Header />

      <main className="p-4 sm:p-6 lg:p-7 space-y-6 max-w-[1720px] w-full mx-auto flex-1">
        {/* PAGE TITLE & VIEW MODE SEGMENTED TOGGLE */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#00194b] text-white flex items-center justify-center shadow-md shadow-blue-900/10 shrink-0">
              <Clock className="w-6 h-6 text-blue-200" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#111B4D] tracking-tight">Attendance</h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {viewMode === 'organization'
                  ? 'Company-wide attendance overview, biometric logs and department punch records.'
                  : 'Your personal attendance scorecard, monthly calendar & biometric punch clock.'}
              </p>
            </div>
          </div>

          {/* Dual Mode Switcher (Visible to Admins / Managers) */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <div className="bg-white p-1 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center gap-1">
              <button
                onClick={() => setViewMode('organization')}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'organization'
                    ? 'bg-[#155EEF] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Organization Attendance</span>
              </button>

              <button
                onClick={() => setViewMode('personal')}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'personal'
                    ? 'bg-[#155EEF] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>My Attendance</span>
              </button>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* VIEW 1: ORGANIZATION / ADMIN ATTENDANCE MANAGEMENT DASHBOARD */}
        {/* ========================================================================= */}
        {viewMode === 'organization' && (
          <div className="space-y-6">
            {/* 1. TOP KPI METRICS CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {/* Card 1: Total Present */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs font-semibold text-slate-500 block mb-1">Present Today</span>
                    <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                      {orgStats.presentCount}
                    </span>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  </div>
                </div>
                <div className="flex items-center gap-1.5 mt-3 pt-2 border-t border-slate-100 text-xs font-semibold text-emerald-600">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>{orgStats.attendanceRate}% Attendance Rate</span>
                </div>
              </div>

              {/* Card 2: Late Arrivals */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs font-semibold text-slate-500 block mb-1">Late Today</span>
                    <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                      {orgStats.lateCount}
                    </span>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5 text-amber-600" />
                  </div>
                </div>
                <div className="flex items-center gap-1 mt-3 pt-2 border-t border-slate-100 text-xs text-slate-500 font-medium">
                  <span>After 09:30 AM punch window</span>
                </div>
              </div>

              {/* Card 3: On Leave */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs font-semibold text-slate-500 block mb-1">On Leave</span>
                    <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                      {orgStats.onLeaveCount}
                    </span>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Coffee className="w-5 h-5 text-blue-600" />
                  </div>
                </div>
                <div className="flex items-center gap-1 mt-3 pt-2 border-t border-slate-100 text-xs text-slate-500 font-medium">
                  <span>Approved HR time off</span>
                </div>
              </div>

              {/* Card 4: Total Absent */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs font-semibold text-slate-500 block mb-1">Absent</span>
                    <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                      {orgStats.absentCount}
                    </span>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                    <AlertCircle className="w-5 h-5 text-rose-600" />
                  </div>
                </div>
                <div className="flex items-center gap-1 mt-3 pt-2 border-t border-slate-100 text-xs text-slate-500 font-medium">
                  <span>Unreported absentees</span>
                </div>
              </div>
            </div>

            {/* 2. FILTER STRIP & ACTION BUTTONS */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Date Navigator */}
                <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl p-1">
                  <button
                    onClick={() => handleShiftDate(-1)}
                    className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none px-2 cursor-pointer"
                  />

                  <button
                    onClick={() => handleShiftDate(1)}
                    className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => setSelectedDate('2026-10-30')}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 px-2 py-0.5 rounded-md hover:bg-blue-50 transition-colors"
                  >
                    Today
                  </button>
                </div>

                {/* Department Filter */}
                <div className="relative">
                  <select
                    value={selectedDept}
                    onChange={(e) => setSelectedDept(e.target.value)}
                    className="pl-3 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer appearance-none"
                  >
                    <option value="All Departments">All Departments</option>
                    <option value="Development">Development</option>
                    <option value="Design">Design</option>
                    <option value="Human Resources">Human Resources</option>
                    <option value="Finance">Finance</option>
                    <option value="Marketing">Marketing</option>
                    <option value="Quality Assurance">Quality Assurance</option>
                    <option value="Executive">Executive</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                {/* Status Filter */}
                <div className="relative">
                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className="pl-3 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer appearance-none"
                  >
                    <option value="All Status">All Status</option>
                    <option value="Present">Present</option>
                    <option value="Late">Late</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Absent">Absent</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                {/* Search Bar */}
                <div className="relative w-48 sm:w-60">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search name or ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Export CSV</span>
                </button>

                <button
                  onClick={() => {
                    setAdjustEmpId(orgRecords[0]?.empId || 'EMP001');
                    setAdjustDate(selectedDate);
                    setIsAdjustModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 bg-[#155EEF] hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adjust Attendance</span>
                </button>
              </div>
            </div>

            {/* 3. ORGANIZATION ATTENDANCE TABLE */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-slate-700">
                      <th className="py-3 px-4 font-bold text-slate-800">Employee</th>
                      <th className="py-3 px-3">Department</th>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3">Check In</th>
                      <th className="py-3 px-3">Check Out</th>
                      <th className="py-3 px-3">Work Hours</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Location</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 text-xs">
                    {isOrgLoading ? (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-slate-400">
                          <div className="inline-flex items-center gap-2">
                            <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                            <span>Loading attendance records from database...</span>
                          </div>
                        </td>
                      </tr>
                    ) : filteredOrgRecords.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-slate-400 font-medium">
                          No attendance records found matching filters.
                        </td>
                      </tr>
                    ) : (
                      filteredOrgRecords.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                          {/* Employee Name & ID */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={r.avatar}
                                alt={r.name}
                                className="w-9 h-9 rounded-full object-cover shrink-0 ring-2 ring-slate-100"
                              />
                              <div className="min-w-0">
                                <h4 className="font-bold text-slate-900 truncate">{r.name}</h4>
                                <span className="text-[11px] text-slate-400 font-medium">{r.empId}</span>
                              </div>
                            </div>
                          </td>

                          {/* Department */}
                          <td className="py-3 px-3">
                            <span className="font-medium text-slate-700">{r.department}</span>
                          </td>

                          {/* Date */}
                          <td className="py-3 px-3 text-slate-500 font-medium">
                            {r.date}
                          </td>

                          {/* Check In */}
                          <td className="py-3 px-3">
                            <span className="font-bold text-slate-800">{r.checkIn}</span>
                          </td>

                          {/* Check Out */}
                          <td className="py-3 px-3">
                            <span className="font-bold text-slate-800">{r.checkOut}</span>
                          </td>

                          {/* Work Hours */}
                          <td className="py-3 px-3">
                            <span className="inline-block px-2 py-0.5 rounded-lg bg-slate-100 font-bold text-slate-700 text-[11px]">
                              {r.workingHours}
                            </span>
                          </td>

                          {/* Status Badge */}
                          <td className="py-3 px-3">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                r.status === 'Present'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                                  : r.status === 'Late'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200/60'
                                  : r.status === 'On Leave' || r.status === 'Leave'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200/60'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200/60'
                              }`}
                            >
                              {r.status}
                            </span>
                          </td>

                          {/* Location */}
                          <td className="py-3 px-3">
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              <span>{r.location}</span>
                            </span>
                          </td>

                          {/* Action */}
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => {
                                setAdjustEmpId(r.empId);
                                setAdjustDate(selectedDate);
                                setAdjustCheckIn(r.checkIn);
                                setAdjustCheckOut(r.checkOut);
                                setAdjustStatus(r.status);
                                setAdjustLocation(r.location);
                                setAdjustNotes(r.notes || '');
                                setIsAdjustModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                              title="Adjust Attendance"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer */}
              <div className="p-3.5 bg-slate-50/60 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Showing {filteredOrgRecords.length} of {orgRecords.length} employee attendance records
                </span>
                <span className="font-semibold text-slate-700">Date: {selectedDate}</span>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 2: PERSONAL ATTENDANCE (PIXEL-PERFECT EMPLOYEE VIEW) */}
        {/* ========================================================================= */}
        {viewMode === 'personal' && (
          <div className="space-y-6">
            {/* Top Stat Cards matching user screenshot */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-500 block">Total Working Days</span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-slate-900">
                    {personalStats.total_working_days}
                  </span>
                  <span className="text-xs text-slate-400 font-semibold">/ {personalStats.total_possible_days}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
                  <div
                    className="bg-blue-600 h-1.5 rounded-full"
                    style={{ width: `${personalStats.working_days_percent}%` }}
                  />
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-500 block">Present Days</span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-emerald-600">
                    {personalStats.present_days}
                  </span>
                  <span className="text-xs text-emerald-600 font-bold">{personalStats.present_percent}%</span>
                </div>
                <div className="w-full bg-emerald-50 rounded-full h-1.5 mt-2 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-1.5 rounded-full"
                    style={{ width: `${personalStats.present_percent}%` }}
                  />
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-500 block">Late Days</span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-amber-600">
                    {personalStats.late_days}
                  </span>
                  <span className="text-xs text-amber-600 font-bold">{personalStats.late_percent}%</span>
                </div>
                <div className="w-full bg-amber-50 rounded-full h-1.5 mt-2 overflow-hidden">
                  <div
                    className="bg-amber-500 h-1.5 rounded-full"
                    style={{ width: `${personalStats.late_percent}%` }}
                  />
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-500 block">Absent Days</span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-rose-600">
                    {personalStats.absent_days}
                  </span>
                  <span className="text-xs text-rose-600 font-bold">{personalStats.absent_percent}%</span>
                </div>
                <div className="w-full bg-rose-50 rounded-full h-1.5 mt-2 overflow-hidden">
                  <div
                    className="bg-rose-500 h-1.5 rounded-full"
                    style={{ width: `${personalStats.absent_percent}%` }}
                  />
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-500 block">On Leave</span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-blue-600">
                    {personalStats.on_leave}
                  </span>
                  <span className="text-xs text-blue-600 font-bold">{personalStats.leave_percent}%</span>
                </div>
                <div className="w-full bg-blue-50 rounded-full h-1.5 mt-2 overflow-hidden">
                  <div
                    className="bg-blue-600 h-1.5 rounded-full"
                    style={{ width: `${personalStats.leave_percent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Main Content Grid: Punch In Card + Monthly Calendar + 31-Day Trend */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column (5 Cols): Live Punch Card & Leave Balances */}
              <div className="lg:col-span-5 space-y-6">
                {/* Punch Clock Card */}
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Today's Punch Record</h3>
                      <p className="text-[11px] text-slate-400">16 May 2024 • Work From Office</p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                      Present
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block mb-0.5 font-medium">Check In</span>
                      <span className="text-base font-extrabold text-slate-900">{todayRecord.check_in}</span>
                    </div>

                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block mb-0.5 font-medium">Check Out</span>
                      <span className="text-base font-extrabold text-slate-900">{todayRecord.check_out}</span>
                    </div>

                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block mb-0.5 font-medium">Total Hours</span>
                      <span className="text-base font-extrabold text-blue-600">{todayRecord.work_hours}</span>
                    </div>

                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block mb-0.5 font-medium">Break Time</span>
                      <span className="text-base font-extrabold text-slate-700">{todayRecord.break_time}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      onClick={handlePunchIn}
                      disabled={isCheckingIn}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-3 rounded-xl text-xs shadow-xs transition-all cursor-pointer"
                    >
                      Punch In
                    </button>
                    <button
                      onClick={handlePunchOut}
                      disabled={isCheckingIn}
                      className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold py-2.5 px-3 rounded-xl text-xs shadow-xs transition-all cursor-pointer"
                    >
                      Punch Out
                    </button>
                  </div>
                </div>

                {/* Leave Balances Card */}
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <h3 className="text-sm font-bold text-slate-900">Leave Balance Quota</h3>
                    <span className="text-xs font-semibold text-blue-600 cursor-pointer">Annual Plan</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {leaveBalances.map((lb) => (
                      <div key={lb.name} className="p-3 rounded-xl bg-slate-50/70 border border-slate-100 space-y-1">
                        <span className="text-xs font-bold text-slate-700">{lb.name}</span>
                        <div className="flex items-baseline justify-between">
                          <span className="text-base font-extrabold text-slate-900">
                            {lb.total - lb.used}
                          </span>
                          <span className="text-[11px] text-slate-400">used {lb.used}/{lb.total}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column (7 Cols): Calendar & 31-Day Trend */}
              <div className="lg:col-span-7 space-y-6">
                {/* 31-Day Hours Trend Chart */}
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Daily Working Hours (May 2024)</h3>
                      <p className="text-[11px] text-slate-400">Target: 8.5 hours per business day</p>
                    </div>
                    <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">
                      Avg 9.1 hrs
                    </span>
                  </div>

                  <div className="h-44 flex items-end justify-between gap-1 pt-6 px-1 border-b border-slate-100">
                    {trendData.slice(0, 31).map((bar, idx) => (
                      <div key={idx} className="flex-1 flex flex-col items-center gap-1 group relative">
                        <div
                          className={`w-full rounded-t-sm transition-all ${
                            bar.status === 'Present'
                              ? 'bg-blue-600 hover:bg-blue-700'
                              : bar.status === 'Late'
                              ? 'bg-amber-500 hover:bg-amber-600'
                              : 'bg-slate-200'
                          }`}
                          style={{ height: `${Math.max(8, (bar.hours / 10) * 130)}px` }}
                        />
                        <span className="text-[9px] text-slate-400 font-semibold">{bar.day}</span>

                        {/* Tooltip */}
                        <div className="absolute -top-7 hidden group-hover:block bg-slate-900 text-white text-[10px] py-0.5 px-1.5 rounded shadow whitespace-nowrap z-20">
                          {bar.hours}h ({bar.status})
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-center gap-6 pt-1 text-[11px] font-semibold text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                      <span>Present</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                      <span>Late</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-200" />
                      <span>Weekend / Off</span>
                    </span>
                  </div>
                </div>

                {/* Recent Punch Logs Table */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
                  <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Recent Attendance Logs</h3>
                    <span className="text-xs font-semibold text-blue-600 cursor-pointer">View Complete Timesheet</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50/70 border-b border-slate-100 text-slate-600 font-semibold">
                          <th className="py-2.5 px-4">Date</th>
                          <th className="py-2.5 px-3">Check In</th>
                          <th className="py-2.5 px-3">Check Out</th>
                          <th className="py-2.5 px-3">Work Hours</th>
                          <th className="py-2.5 px-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                        {recentLogs.map((log, index) => (
                          <tr key={index} className="hover:bg-slate-50/50">
                            <td className="py-2.5 px-4 font-semibold text-slate-900">{log.date}</td>
                            <td className="py-2.5 px-3">{log.check_in}</td>
                            <td className="py-2.5 px-3">{log.check_out}</td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">{log.work_hours}</td>
                            <td className="py-2.5 px-4 text-right">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  log.status === 'Present'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : log.status === 'Late'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {log.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MANUAL ADJUSTMENT MODAL */}
      {isAdjustModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Adjust Employee Attendance</h3>
              <button
                onClick={() => setIsAdjustModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdjustment} className="space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Select Employee</label>
                <select
                  value={adjustEmpId}
                  onChange={(e) => setAdjustEmpId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-medium"
                >
                  {orgRecords.map((r) => (
                    <option key={r.empId} value={r.empId}>
                      {r.name} ({r.empId} - {r.department})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Date</label>
                  <input
                    type="date"
                    value={adjustDate}
                    onChange={(e) => setAdjustDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-medium"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Status</label>
                  <select
                    value={adjustStatus}
                    onChange={(e) => setAdjustStatus(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-medium"
                  >
                    <option value="Present">Present</option>
                    <option value="Late">Late</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Absent">Absent</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Check In Time</label>
                  <input
                    type="text"
                    value={adjustCheckIn}
                    onChange={(e) => setAdjustCheckIn(e.target.value)}
                    placeholder="09:00 AM"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-medium"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Check Out Time</label>
                  <input
                    type="text"
                    value={adjustCheckOut}
                    onChange={(e) => setAdjustCheckOut(e.target.value)}
                    placeholder="06:00 PM"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Location</label>
                <select
                  value={adjustLocation}
                  onChange={(e) => setAdjustLocation(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-medium"
                >
                  <option value="Office">Office</option>
                  <option value="Remote">Remote</option>
                  <option value="Onsite Client">Onsite Client</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Adjustment Reason / Notes</label>
                <textarea
                  rows={2}
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  placeholder="e.g., Biometric sensor failure, manual manager adjustment"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 font-medium"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAdjust}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 shadow-xs disabled:opacity-60"
                >
                  {isSubmittingAdjust ? 'Saving...' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
