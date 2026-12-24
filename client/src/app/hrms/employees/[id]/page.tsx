'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  Edit2,
  MoreHorizontal,
  ChevronDown,
  Mail,
  Phone,
  Building,
  Briefcase,
  Calendar,
  Clock,
  Eye,
  CalendarCheck,
  Plane,
  CreditCard,
  TrendingUp,
  FileText,
  History,
  Key,
  Send,
  Download,
  Power,
  Camera,
  Trash2,
  CheckCircle2,
  X,
  Plus,
  Search,
  Filter,
  Check,
  FileCheck,
  Shield,
  MapPin,
  User,
  ExternalLink,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { getEmployeeById, saveEmployee, EmployeeRecord, INITIAL_EMPLOYEES } from '@/utils/employeesStore';

export default function EmployeeDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const empId = (params?.id as string) || '1';

  const [employee, setEmployee] = useState<EmployeeRecord>(INITIAL_EMPLOYEES[0]);
  const [activeTab, setActiveTab] = useState<'overview' | 'attendance' | 'leave' | 'payroll' | 'performance' | 'documents' | 'activity'>('overview');
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editSection, setEditSection] = useState<'all' | 'personal' | 'employment' | 'address' | 'status'>('all');
  const [showApplyLeaveModal, setShowApplyLeaveModal] = useState(false);
  const [showUploadDocModal, setShowUploadDocModal] = useState(false);

  // Edit form state
  const [formData, setFormData] = useState<Partial<EmployeeRecord>>({});

  useEffect(() => {
    const loaded = getEmployeeById(empId);
    if (loaded) {
      setEmployee(loaded);
      setFormData(loaded);
    }
  }, [empId]);

  const handleOpenEdit = (section: 'all' | 'personal' | 'employment' | 'address' | 'status') => {
    setEditSection(section);
    setFormData(employee);
    setShowEditModal(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: EmployeeRecord = {
      ...employee,
      ...formData,
      tags: [
        { text: formData.role || employee.role || 'Team Lead', color: 'bg-purple-50 text-purple-700' },
        { text: formData.department || employee.department || 'Management', color: 'bg-blue-50 text-blue-700' },
        { text: formData.employmentType || employee.employmentType || 'Full Time', color: 'bg-slate-100 text-slate-700' },
      ],
    };
    saveEmployee(updated);
    setEmployee(updated);
    setShowEditModal(false);
    showGlobalToast('Profile Updated', 'Employee details updated successfully!', 'success');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const updated = { ...employee, avatarImg: reader.result as string };
        saveEmployee(updated);
        setEmployee(updated);
        showGlobalToast('Photo Updated', 'Profile photo updated successfully', 'success');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemovePhoto = () => {
    const updated = { ...employee, avatarImg: undefined };
    saveEmployee(updated);
    setEmployee(updated);
    showGlobalToast('Photo Removed', 'Profile photo removed', 'info');
  };

  // Leave Form state
  const [leaveType, setLeaveType] = useState('Casual Leave');
  const [leaveFrom, setLeaveFrom] = useState('2026-11-04');
  const [leaveTo, setLeaveTo] = useState('2026-11-05');
  const [leaveReason, setLeaveReason] = useState('');

  const [leaveHistoryList, setLeaveHistoryList] = useState([
    {
      id: 'L-101',
      type: 'Casual Leave',
      from: '28 Oct 2026',
      to: '29 Oct 2026',
      days: 2,
      reason: 'Personal family event',
      appliedOn: '25 Oct 2026',
      approvedBy: 'Rahul Patel',
      status: 'Approved',
    },
    {
      id: 'L-100',
      type: 'Sick Leave',
      from: '12 Sep 2026',
      to: '13 Sep 2026',
      days: 2,
      reason: 'Viral fever & medical rest',
      appliedOn: '12 Sep 2026',
      approvedBy: 'Rahul Patel',
      status: 'Approved',
    },
    {
      id: 'L-099',
      type: 'Earned Leave',
      from: '15 Aug 2026',
      to: '16 Aug 2026',
      days: 2,
      reason: 'Outstation vacation',
      appliedOn: '01 Aug 2026',
      approvedBy: 'Rahul Patel',
      status: 'Approved',
    },
  ]);

  const handleApplyLeave = (e: React.FormEvent) => {
    e.preventDefault();
    const newEntry = {
      id: `L-${Date.now().toString().slice(-3)}`,
      type: leaveType,
      from: leaveFrom,
      to: leaveTo,
      days: 2,
      reason: leaveReason || 'Planned time off',
      appliedOn: 'Today',
      approvedBy: 'Pending Review',
      status: 'Pending',
    };
    setLeaveHistoryList([newEntry, ...leaveHistoryList]);
    setShowApplyLeaveModal(false);
    showGlobalToast('Leave Applied', `Leave request for ${leaveType} submitted!`, 'success');
  };

  // Documents state
  const [docsList, setDocsList] = useState([
    { id: '1', name: 'Aadhaar_Card_Verified.pdf', category: 'Identity Proof', size: '1.2 MB', uploadedOn: '01 Jan 2024', status: 'Verified' },
    { id: '2', name: 'PAN_Card.jpg', category: 'Tax Document', size: '800 KB', uploadedOn: '01 Jan 2024', status: 'Verified' },
    { id: '3', name: 'Degree_Certificate_BTech.pdf', category: 'Education', size: '2.4 MB', uploadedOn: '01 Jan 2024', status: 'Verified' },
    { id: '4', name: 'Employment_Offer_Letter.pdf', category: 'HR Agreement', size: '1.8 MB', uploadedOn: '01 Jan 2024', status: 'Verified' },
    { id: '5', name: 'Experience_Relieving_Letter.pdf', category: 'Work History', size: '1.5 MB', uploadedOn: '01 Jan 2024', status: 'Verified' },
    { id: '6', name: 'Non_Disclosure_Agreement_NDA.pdf', category: 'Legal', size: '950 KB', uploadedOn: '01 Jan 2024', status: 'Verified' },
  ]);
  const [newDocName, setNewDocName] = useState('');
  const [newDocCategory, setNewDocCategory] = useState('Certificate');

  const handleUploadDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocName.trim()) return;
    const newDoc = {
      id: Date.now().toString(),
      name: newDocName.endsWith('.pdf') ? newDocName : `${newDocName}.pdf`,
      category: newDocCategory,
      size: '1.1 MB',
      uploadedOn: 'Today',
      status: 'Verified',
    };
    setDocsList([newDoc, ...docsList]);
    setShowUploadDocModal(false);
    setNewDocName('');
    showGlobalToast('Document Uploaded', `${newDoc.name} uploaded successfully!`, 'success');
  };

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-7 space-y-6 max-w-[1600px] w-full mx-auto">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
          <Link href="/" className="hover:text-blue-600 transition-colors">Home</Link>
          <span>&gt;</span>
          <Link href="/hrms" className="hover:text-blue-600 transition-colors">HRMS</Link>
          <span>&gt;</span>
          <Link href="/hrms/employees" className="hover:text-blue-600 transition-colors">Employees</Link>
          <span>&gt;</span>
          <span className="text-blue-600 font-semibold">Employee Details</span>
        </div>

        {/* Top Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Employee Details</h1>
            <p className="text-xs text-slate-400 font-medium mt-0.5">
              View complete information, activities and records of the employee.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            {/* Back Button */}
            <Link
              href="/hrms/employees"
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-2xs flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4 text-slate-400" />
              <span>Back to Employees</span>
            </Link>

            {/* Edit Employee Button */}
            <Link
              href={`/hrms/employees/${employee.id || empId}/edit`}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-md shadow-blue-500/20 flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Edit2 className="w-4 h-4" />
              <span>Edit Employee</span>
            </Link>
          </div>
        </div>

        {/* Top Employee Profile Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            {/* Left: Avatar, Name, Badges & Contacts */}
            <div className="flex items-center gap-5">
              {/* Avatar with Online/Active Badge */}
              <div className="relative shrink-0">
                {employee.avatarImg ? (
                  <img
                    src={employee.avatarImg}
                    alt={employee.name}
                    className="w-20 h-20 rounded-full object-cover border-4 border-slate-50 shadow-md ring-1 ring-slate-200"
                  />
                ) : (
                  <div className={`w-20 h-20 rounded-full ${employee.avatarBg} text-white flex items-center justify-center text-2xl font-bold border-4 border-slate-50 shadow-md`}>
                    {employee.avatarInitials}
                  </div>
                )}
                {/* Green Active Dot */}
                <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white ring-2 ring-emerald-100" />
              </div>

              {/* Information */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-xl font-bold text-slate-900 tracking-tight">{employee.name}</h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                    {employee.status}
                  </span>
                </div>

                <p className="text-xs font-semibold text-slate-500">
                  {employee.designation} <span className="text-slate-300">|</span> <span className="font-mono text-slate-700">{employee.employeeId}</span>
                </p>

                {/* Email & Phone */}
                <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                  <div className="flex items-center gap-1.5 text-blue-600 hover:underline">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span>{employee.email}</span>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{employee.phone}</span>
                  </div>
                </div>

                {/* Role and Type Badges */}
                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-100">
                    {employee.role || 'Team Lead'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                    {employee.department}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200/80">
                    {employee.employmentType || 'Full Time'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: 4 Metric Stat Widgets */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 lg:gap-4 shrink-0">
              {/* Department */}
              <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-xl flex items-center gap-3 min-w-[130px]">
                <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <Building className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block uppercase">Department</span>
                  <p className="text-xs font-bold text-slate-800 leading-tight">{employee.department}</p>
                </div>
              </div>

              {/* Work Type */}
              <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-xl flex items-center gap-3 min-w-[130px]">
                <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block uppercase">Work Type</span>
                  <p className="text-xs font-bold text-slate-800 leading-tight">{employee.workType}</p>
                </div>
              </div>

              {/* Joining Date */}
              <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-xl flex items-center gap-3 min-w-[130px]">
                <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block uppercase">Joining Date</span>
                  <p className="text-xs font-bold text-slate-800 leading-tight">{employee.joiningDate}</p>
                </div>
              </div>

              {/* Experience */}
              <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-xl flex items-center gap-3 min-w-[130px]">
                <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block uppercase">Experience</span>
                  <p className="text-xs font-bold text-slate-800 leading-tight">{employee.experience || '1.5 Years'}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Horizontal Navigation Tabs */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs px-4 flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'overview', label: 'Overview', icon: Eye },
            { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
            { id: 'leave', label: 'Leave History', icon: Plane },
            { id: 'payroll', label: 'Payroll', icon: CreditCard },
            { id: 'performance', label: 'Performance', icon: TrendingUp },
            { id: 'documents', label: 'Documents', icon: FileText },
            { id: 'activity', label: 'Activity Log', icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-3.5 px-4 text-xs font-bold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW CONTENT */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* 2 Column Main Section */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column (8 cols): Personal, Employment, Address */}
              <div className="lg:col-span-8 space-y-6">
                {/* 1. Personal Information Card */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <User className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">Personal Information</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit('personal')}
                      className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3 text-slate-400" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Full Name</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.name}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Employee ID</span>
                      <p className="font-bold text-slate-900 mt-0.5 font-mono">{employee.employeeId}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Date of Birth</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.dob || '12 Apr 2000'}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Gender</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.gender || 'Male'}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Email Address</span>
                      <p className="font-bold text-slate-900 mt-0.5 truncate">{employee.email}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Phone Number</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.phone}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Alternate Phone</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.alternatePhone || '+91 91234 56789'}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Blood Group</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.bloodGroup || 'B+'}</p>
                    </div>
                  </div>
                </div>

                {/* 2. Employment Information Card */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Briefcase className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">Employment Information</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit('employment')}
                      className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3 text-slate-400" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Designation</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.designation}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Department</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.department}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Work Type</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.workType}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Joining Date</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.joiningDate}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Reporting Manager</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.reportingManager || 'Rahul Patel'}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Employment Type</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.employmentType || 'Full Time'}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Probation Period</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.probationPeriod || '3 Months'}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Confirmation Date</span>
                      <p className="font-bold text-slate-900 mt-0.5">{employee.confirmationDate || '01 Apr 2024'}</p>
                    </div>
                  </div>
                </div>

                {/* 3. Address Information Card */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">Address Information</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit('address')}
                      className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3 text-slate-400" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Current Address</span>
                      <p className="font-bold text-slate-900 mt-0.5">
                        {employee.address || '102, Shreeji Residency, Near Alkapuri, Vadodara, Gujarat, 390007'}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">City</span>
                        <p className="font-bold text-slate-900 mt-0.5">{employee.city || 'Vadodara'}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">State</span>
                        <p className="font-bold text-slate-900 mt-0.5">{employee.state || 'Gujarat'}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">Country</span>
                        <p className="font-bold text-slate-900 mt-0.5">{employee.country || 'India'}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">Pincode</span>
                        <p className="font-bold text-slate-900 mt-0.5 font-mono">{employee.pincode || '390007'}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column (4 cols): Profile Photo, Status & Role, Quick Actions */}
              <div className="lg:col-span-4 space-y-6">
                {/* 1. Profile Photo Card */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Camera className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">Profile Photo</h3>
                    </div>
                    <label className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 flex items-center gap-1 transition-colors cursor-pointer">
                      <Edit2 className="w-3 h-3 text-slate-400" />
                      <span>Edit</span>
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                  </div>

                  <div className="flex items-center gap-4">
                    {employee.avatarImg ? (
                      <img
                        src={employee.avatarImg}
                        alt={employee.name}
                        className="w-16 h-16 rounded-full object-cover border-2 border-slate-200 shadow-sm shrink-0"
                      />
                    ) : (
                      <div className={`w-16 h-16 rounded-full ${employee.avatarBg} text-white flex items-center justify-center font-bold text-xl shrink-0`}>
                        {employee.avatarInitials}
                      </div>
                    )}

                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-2">
                        <label className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors">
                          <Camera className="w-3.5 h-3.5" />
                          <span>Change Photo</span>
                          <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                        </label>
                        <button
                          type="button"
                          onClick={handleRemovePhoto}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-400">JPG, PNG (Max 2MB)</p>
                    </div>
                  </div>
                </div>

                {/* 2. Status & Role Card */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <Shield className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">Status & Role</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit('status')}
                      className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3 text-slate-400" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Status</span>
                      <div className="mt-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {employee.status}
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Role</span>
                      <div className="mt-1">
                        <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold bg-purple-50 text-purple-700">
                          {employee.role || 'Team Lead'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Access Level</span>
                      <div className="mt-1">
                        <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700">
                          {employee.accessLevel || 'Management'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Last Login</span>
                      <p className="font-semibold text-slate-800 mt-1">{employee.lastLogin || '15 Oct 2026, 10:30 AM'}</p>
                    </div>
                  </div>
                </div>

                {/* 3. Quick Actions Card */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
                  <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">Quick Actions</h3>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => showGlobalToast('Password Reset', 'Password reset instructions sent!', 'success')}
                      className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Key className="w-4 h-4 text-blue-600" />
                      <span>Reset Password</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => showGlobalToast('Email Sent', `Direct mail sent to ${employee.email}`, 'info')}
                      className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Mail className="w-4 h-4 text-blue-600" />
                      <span>Send Email</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => showGlobalToast('Profile Download', 'Generating employee PDF record...', 'success')}
                      className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-blue-600" />
                      <span>Download Profile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const newStatus = employee.status === 'Active' ? 'Inactive' : 'Active';
                        const updated = { ...employee, status: newStatus as any };
                        setEmployee(updated);
                        saveEmployee(updated);
                        showGlobalToast('Status Updated', `Employee marked as ${newStatus}`, 'info');
                      }}
                      className="p-2.5 rounded-xl border border-rose-200 bg-rose-50/50 hover:bg-rose-50 text-xs font-bold text-rose-600 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Power className="w-4 h-4 text-rose-600" />
                      <span>{employee.status === 'Active' ? 'Deactivate' : 'Activate'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom 4 Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* 1. Attendance Summary */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CalendarCheck className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-bold text-slate-900">Attendance Summary</h4>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
                    This Month
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center pt-1">
                  <div className="p-2 rounded-xl bg-emerald-50/60 border border-emerald-100">
                    <p className="text-base font-extrabold text-emerald-600">
                      {employee.attendanceSummary?.present ?? 20}
                    </p>
                    <span className="text-[10px] font-semibold text-slate-500">Present</span>
                  </div>
                  <div className="p-2 rounded-xl bg-rose-50/60 border border-rose-100">
                    <p className="text-base font-extrabold text-rose-600">
                      {employee.attendanceSummary?.absent ?? 3}
                    </p>
                    <span className="text-[10px] font-semibold text-slate-500">Absent</span>
                  </div>
                  <div className="p-2 rounded-xl bg-amber-50/60 border border-amber-100">
                    <p className="text-base font-extrabold text-amber-600">
                      {employee.attendanceSummary?.halfDay ?? 2}
                    </p>
                    <span className="text-[10px] font-semibold text-slate-500">Half Day</span>
                  </div>
                  <div className="p-2 rounded-xl bg-purple-50/60 border border-purple-100">
                    <p className="text-base font-extrabold text-purple-600">
                      {employee.attendanceSummary?.leave ?? 0}
                    </p>
                    <span className="text-[10px] font-semibold text-slate-500">Leave</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('attendance')}
                  className="w-full text-center text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center justify-center gap-1 pt-1 cursor-pointer"
                >
                  <span>View Details</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 2. Leave Summary */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Plane className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-bold text-slate-900">Leave Summary</h4>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
                    This Year
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center pt-1">
                  <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/70">
                    <p className="text-base font-extrabold text-slate-900">
                      {employee.leaveSummary?.total ?? 12}
                    </p>
                    <span className="text-[10px] font-semibold text-slate-500">Total Leaves</span>
                  </div>
                  <div className="p-2 rounded-xl bg-rose-50/60 border border-rose-100">
                    <p className="text-base font-extrabold text-rose-600">
                      {employee.leaveSummary?.used ?? 6}
                    </p>
                    <span className="text-[10px] font-semibold text-slate-500">Used</span>
                  </div>
                  <div className="p-2 rounded-xl bg-amber-50/60 border border-amber-100">
                    <p className="text-base font-extrabold text-amber-600">
                      {employee.leaveSummary?.remaining ?? 6}
                    </p>
                    <span className="text-[10px] font-semibold text-slate-500">Remaining</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('leave')}
                  className="w-full text-center text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center justify-center gap-1 pt-1 cursor-pointer"
                >
                  <span>View Details</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 3. Payroll Summary */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-bold text-slate-900">Payroll Summary</h4>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
                    Latest Salary
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-center pt-1">
                  <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/70">
                    <p className="text-base font-extrabold text-slate-900">
                      {employee.monthlySalary || '₹85,000'}
                    </p>
                    <span className="text-[10px] font-semibold text-slate-500">Monthly Salary</span>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/70">
                    <p className="text-base font-extrabold text-slate-900">
                      {employee.annualCtc || '₹5,10,000'}
                    </p>
                    <span className="text-[10px] font-semibold text-slate-500">CTC (Annual)</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('payroll')}
                  className="w-full text-center text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center justify-center gap-1 pt-1 cursor-pointer"
                >
                  <span>View Details</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 4. Performance Summary */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-bold text-slate-900">Performance Summary</h4>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
                    Current Year
                  </span>
                </div>

                <div className="flex items-center justify-center gap-4 py-1">
                  {/* Circular Gauge */}
                  <div className="relative w-14 h-14 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                      <path
                        className="text-slate-100"
                        strokeWidth="3.5"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                      <path
                        className="text-emerald-500"
                        strokeDasharray={`${employee.performanceScore || 85}, 100`}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    </svg>
                    <span className="absolute text-xs font-extrabold text-slate-900">
                      {employee.performanceScore || 85}%
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block uppercase">Overall Rating</span>
                    <p className="text-sm font-bold text-slate-900">{employee.performanceRating || 'Very Good'}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('performance')}
                  className="w-full text-center text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center justify-center gap-1 pt-1 cursor-pointer"
                >
                  <span>View Details</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ATTENDANCE CONTENT */}
        {activeTab === 'attendance' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs text-center">
                <span className="text-[10px] uppercase font-bold text-slate-400">Total Days</span>
                <p className="text-lg font-bold text-slate-900 mt-1">25</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs text-center">
                <span className="text-[10px] uppercase font-bold text-emerald-600">Present</span>
                <p className="text-lg font-bold text-emerald-600 mt-1">20</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs text-center">
                <span className="text-[10px] uppercase font-bold text-rose-600">Absent</span>
                <p className="text-lg font-bold text-rose-600 mt-1">3</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs text-center">
                <span className="text-[10px] uppercase font-bold text-amber-600">Half Day</span>
                <p className="text-lg font-bold text-amber-600 mt-1">2</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs text-center">
                <span className="text-[10px] uppercase font-bold text-blue-600">Overtime</span>
                <p className="text-lg font-bold text-blue-600 mt-1">14.5 hrs</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs text-center">
                <span className="text-[10px] uppercase font-bold text-slate-700">Attendance Rate</span>
                <p className="text-lg font-bold text-slate-900 mt-1">88%</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Attendance Logs - October 2026</h3>
                  <p className="text-xs text-slate-400">Daily punch in/out timestamps, working hours, and status.</p>
                </div>
                <button
                  type="button"
                  onClick={() => showGlobalToast('Export Report', 'Attendance report exported as CSV.', 'success')}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                  <span>Export Report</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-slate-500 font-bold uppercase text-[10px] border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Day</th>
                      <th className="py-3 px-4">Punch In</th>
                      <th className="py-3 px-4">Punch Out</th>
                      <th className="py-3 px-4">Work Hours</th>
                      <th className="py-3 px-4">Overtime</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {[
                      { date: '30 Oct 2026', day: 'Friday', in: '09:12 AM', out: '06:30 PM', hrs: '9h 18m', ot: '0h 18m', status: 'Present' },
                      { date: '29 Oct 2026', day: 'Thursday', in: '09:05 AM', out: '07:15 PM', hrs: '10h 10m', ot: '1h 10m', status: 'Present' },
                      { date: '28 Oct 2026', day: 'Wednesday', in: '09:25 AM', out: '06:05 PM', hrs: '8h 40m', ot: '-', status: 'Present' },
                      { date: '27 Oct 2026', day: 'Tuesday', in: '09:10 AM', out: '01:30 PM', hrs: '4h 20m', ot: '-', status: 'Half Day' },
                      { date: '26 Oct 2026', day: 'Monday', in: '-', out: '-', hrs: '0h', ot: '-', status: 'Absent' },
                      { date: '23 Oct 2026', day: 'Friday', in: '09:00 AM', out: '06:15 PM', hrs: '9h 15m', ot: '0h 15m', status: 'Present' },
                    ].map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-semibold text-slate-900">{row.date}</td>
                        <td className="py-3 px-4 text-slate-500">{row.day}</td>
                        <td className="py-3 px-4 font-mono">{row.in}</td>
                        <td className="py-3 px-4 font-mono">{row.out}</td>
                        <td className="py-3 px-4 font-semibold">{row.hrs}</td>
                        <td className="py-3 px-4 text-blue-600 font-mono">{row.ot}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              row.status === 'Present'
                                ? 'bg-emerald-50 text-emerald-700'
                                : row.status === 'Half Day'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                row.status === 'Present'
                                  ? 'bg-emerald-500'
                                  : row.status === 'Half Day'
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                              }`}
                            />
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: LEAVE HISTORY CONTENT */}
        {activeTab === 'leave' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
                <span className="text-[10px] uppercase font-bold text-slate-400">Casual Leave (CL)</span>
                <p className="text-xl font-bold text-slate-900 mt-1">4 <span className="text-xs font-normal text-slate-400">/ 6 left</span></p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
                <span className="text-[10px] uppercase font-bold text-slate-400">Sick Leave (SL)</span>
                <p className="text-xl font-bold text-slate-900 mt-1">5 <span className="text-xs font-normal text-slate-400">/ 6 left</span></p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
                <span className="text-[10px] uppercase font-bold text-slate-400">Earned / Privilege Leave</span>
                <p className="text-xl font-bold text-slate-900 mt-1">9 <span className="text-xs font-normal text-slate-400">/ 12 left</span></p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Total Balance</span>
                  <p className="text-xl font-bold text-blue-600 mt-1">18 Days</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowApplyLeaveModal(true)}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Apply Leave</span>
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Leave Applications & History</h3>
                <span className="text-xs text-slate-400 font-medium">Showing all 2026 requests</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-slate-500 font-bold uppercase text-[10px] border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">Leave ID</th>
                      <th className="py-3 px-4">Leave Type</th>
                      <th className="py-3 px-4">Period</th>
                      <th className="py-3 px-4">Days</th>
                      <th className="py-3 px-4">Reason</th>
                      <th className="py-3 px-4">Applied On</th>
                      <th className="py-3 px-4">Reviewed By</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {leaveHistoryList.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-mono font-bold text-blue-600">{row.id}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{row.type}</td>
                        <td className="py-3 px-4">{row.from} to {row.to}</td>
                        <td className="py-3 px-4 font-bold">{row.days}</td>
                        <td className="py-3 px-4 text-slate-500 max-w-[200px] truncate">{row.reason}</td>
                        <td className="py-3 px-4 text-slate-400">{row.appliedOn}</td>
                        <td className="py-3 px-4">{row.approvedBy}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              row.status === 'Approved'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: PAYROLL CONTENT */}
        {activeTab === 'payroll' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Earnings & Deductions Breakdown (8 cols) */}
              <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-bold text-slate-900">Salary Structure Breakdown</h3>
                  <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                    Active Structure
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Earnings */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Monthly Earnings</h4>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                        <span className="text-slate-600">Basic Salary</span>
                        <span className="font-bold text-slate-900">₹45,000</span>
                      </div>
                      <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                        <span className="text-slate-600">House Rent Allowance (HRA)</span>
                        <span className="font-bold text-slate-900">₹20,000</span>
                      </div>
                      <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                        <span className="text-slate-600">Special Allowance</span>
                        <span className="font-bold text-slate-900">₹15,000</span>
                      </div>
                      <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                        <span className="text-slate-600">Conveyance Allowance</span>
                        <span className="font-bold text-slate-900">₹5,000</span>
                      </div>
                      <div className="flex items-center justify-between p-2.5 rounded-lg bg-blue-50 font-bold text-blue-900">
                        <span>Total Gross Earnings</span>
                        <span>₹85,000</span>
                      </div>
                    </div>
                  </div>

                  {/* Deductions */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Monthly Deductions</h4>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                        <span className="text-slate-600">Provident Fund (PF)</span>
                        <span className="font-bold text-slate-900">₹3,600</span>
                      </div>
                      <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                        <span className="text-slate-600">Professional Tax (PT)</span>
                        <span className="font-bold text-slate-900">₹200</span>
                      </div>
                      <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                        <span className="text-slate-600">TDS / Income Tax</span>
                        <span className="font-bold text-slate-900">₹0</span>
                      </div>
                      <div className="flex items-center justify-between p-2.5 rounded-lg bg-rose-50 font-bold text-rose-900">
                        <span>Total Deductions</span>
                        <span>₹3,800</span>
                      </div>
                      <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50 font-bold text-emerald-900 text-sm">
                        <span>Net Take-Home Salary</span>
                        <span>₹81,200</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bank Details (4 cols) */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <CreditCard className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">Disbursement Account</h3>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Bank Name</span>
                    <p className="font-bold text-slate-900 mt-0.5">HDFC Bank Ltd.</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Account Number</span>
                    <p className="font-bold text-slate-900 mt-0.5 font-mono">•••• •••• •••• 5678</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">IFSC Code</span>
                    <p className="font-bold text-slate-900 mt-0.5 font-mono">HDFC0001234</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Account Type</span>
                    <p className="font-bold text-slate-900 mt-0.5">Salary Savings Account</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">PAN Card</span>
                    <p className="font-bold text-slate-900 mt-0.5 font-mono">ABCDE1234F</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Payslips Table */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Recent Payslips</h3>
                <span className="text-xs text-slate-400">Generated automatically on the 1st of each month</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-slate-500 font-bold uppercase text-[10px] border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">Pay Period</th>
                      <th className="py-3 px-4">Disbursed Date</th>
                      <th className="py-3 px-4">Gross</th>
                      <th className="py-3 px-4">Deductions</th>
                      <th className="py-3 px-4">Net Disbursed</th>
                      <th className="py-3 px-4">Payment Method</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {[
                      { month: 'September 2026', date: '01 Oct 2026', gross: '₹85,000', ded: '₹3,800', net: '₹81,200', mode: 'Bank Transfer (NEFT)', status: 'Paid' },
                      { month: 'August 2026', date: '01 Sep 2026', gross: '₹85,000', ded: '₹3,800', net: '₹81,200', mode: 'Bank Transfer (NEFT)', status: 'Paid' },
                      { month: 'July 2026', date: '01 Aug 2026', gross: '₹85,000', ded: '₹3,800', net: '₹81,200', mode: 'Bank Transfer (NEFT)', status: 'Paid' },
                    ].map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-bold text-slate-900">{row.month}</td>
                        <td className="py-3 px-4 text-slate-500">{row.date}</td>
                        <td className="py-3 px-4 font-semibold">{row.gross}</td>
                        <td className="py-3 px-4 text-rose-600">{row.ded}</td>
                        <td className="py-3 px-4 font-bold text-emerald-700">{row.net}</td>
                        <td className="py-3 px-4 text-slate-500">{row.mode}</td>
                        <td className="py-3 px-4">
                          <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700">
                            {row.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => showGlobalToast('Download Payslip', `Payslip for ${row.month} downloaded.`, 'success')}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>PDF</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: PERFORMANCE CONTENT */}
        {activeTab === 'performance' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Scorecard and Skills (7 cols) */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Key Performance Indicators (KPIs)</h3>
                    <p className="text-xs text-slate-400">Quarterly assessment metrics and weighted ratings.</p>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold">
                    Overall: 85% (Very Good)
                  </span>
                </div>

                <div className="space-y-4">
                  {[
                    { label: 'Technical Execution & Architecture', score: 90, color: 'bg-emerald-500' },
                    { label: 'Team Leadership & Mentorship', score: 88, color: 'bg-purple-500' },
                    { label: 'Sprint Deliverables & Timeliness', score: 85, color: 'bg-blue-500' },
                    { label: 'Client Communication & Feedback', score: 82, color: 'bg-amber-500' },
                    { label: 'Innovation & Problem Solving', score: 85, color: 'bg-indigo-500' },
                  ].map((kpi, i) => (
                    <div key={i} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-800">{kpi.label}</span>
                        <span className="text-slate-600 font-bold">{kpi.score}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${kpi.color}`}
                          style={{ width: `${kpi.score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Goals and Reviewer Notes (5 cols) */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">Assigned Goals & Objectives</h3>
                  <div className="space-y-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">Deploy HRMS Core Modules</span>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">Completed</span>
                      </div>
                      <p className="text-slate-500 text-[11px]">Deliver HRMS employee onboarding and details view.</p>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">Team Code Review SLA &lt; 4 Hours</span>
                        <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">In Progress</span>
                      </div>
                      <p className="text-slate-500 text-[11px]">Achieve turnaround time for pull request reviews.</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Appraisal Review Notes</h3>
                  <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
                    &quot;Himanshu continues to demonstrate solid technical stewardship and strong team leadership across our key products. Recommended for annual leadership incentive.&quot;
                  </p>
                  <p className="text-[11px] text-slate-400 font-semibold">— Rahul Patel (Engineering Manager)</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: DOCUMENTS CONTENT */}
        {activeTab === 'documents' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Employee Documents & Certificates</h3>
                <p className="text-xs text-slate-400">KYC verification, educational degrees, and employment agreements.</p>
              </div>

              <button
                type="button"
                onClick={() => setShowUploadDocModal(true)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Upload Document</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {docsList.map((doc) => (
                <div key={doc.id} className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3 flex flex-col justify-between">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <FileCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-bold text-slate-900 truncate" title={doc.name}>
                        {doc.name}
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">{doc.category} • {doc.size}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                        {doc.status}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <span className="text-[11px] text-slate-400">Added {doc.uploadedOn}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => showGlobalToast('Viewing Document', `Opening ${doc.name}...`, 'info')}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
                        title="View"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => showGlobalToast('Downloaded', `Downloading ${doc.name}`, 'success')}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
                        title="Download"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDocsList(docsList.filter((d) => d.id !== doc.id));
                          showGlobalToast('Deleted', `Removed ${doc.name}`, 'info');
                        }}
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 7: ACTIVITY LOG CONTENT */}
        {activeTab === 'activity' && (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Audit Trail & Activity Log</h3>
                <p className="text-xs text-slate-400">Timestamped record of events, status changes, and administrative actions.</p>
              </div>
              <span className="text-xs font-semibold text-slate-500">Live Synchronized</span>
            </div>

            <div className="space-y-4 relative pl-4 border-l-2 border-blue-100 ml-2">
              {[
                { time: 'Today, 09:12 AM', title: 'Clocked In', desc: 'Employee clocked in via Web Portal (IP: 192.168.1.45)', tag: 'Attendance' },
                { time: '28 Oct 2026, 04:30 PM', title: 'Leave Application Approved', desc: 'Casual leave for 28-29 Oct approved by Rahul Patel', tag: 'Leave' },
                { time: '15 Oct 2026, 10:30 AM', title: 'Logged In Successfully', desc: 'Successful login into NetSec ERP Workspace', tag: 'Security' },
                { time: '01 Oct 2026, 12:00 AM', title: 'Salary Slip Disbursed', desc: 'September 2026 payslip generated & sent via email', tag: 'Payroll' },
                { time: '15 Aug 2026, 02:15 PM', title: 'Role Promoted to Team Lead', desc: 'Designation updated to Project Manager and role to Team Lead by Admin', tag: 'HR Action' },
                { time: '01 Jan 2024, 09:00 AM', title: 'Employee Onboarded', desc: 'Initial profile registered under Management Department', tag: 'System' },
              ].map((act, i) => (
                <div key={i} className="relative space-y-1">
                  <div className="absolute -left-[23px] top-1 w-3 h-3 rounded-full bg-blue-600 ring-4 ring-blue-50" />
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">{act.title}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">{act.tag}</span>
                    <span className="text-[10px] text-slate-400 ml-auto">{act.time}</span>
                  </div>
                  <p className="text-xs text-slate-500">{act.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* EDIT EMPLOYEE MODAL */}
        {showEditModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Edit2 className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">Edit Employee Details</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      value={formData.name || ''}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
                    <input
                      type="text"
                      value={formData.designation || ''}
                      onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                    <input
                      type="text"
                      value={formData.department || ''}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Work Type</label>
                    <select
                      value={formData.workType || 'Office'}
                      onChange={(e) => setFormData({ ...formData, workType: e.target.value as any })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    >
                      <option value="Office">Office</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="Remote">Remote</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                    <input
                      type="email"
                      value={formData.email || ''}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                    <input
                      type="tel"
                      value={formData.phone || ''}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                    <select
                      value={formData.status || 'Active'}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="On Leave">On Leave</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
                    <input
                      type="text"
                      value={formData.role || ''}
                      onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Current Address</label>
                    <textarea
                      rows={2}
                      value={formData.address || ''}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 cursor-pointer"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* APPLY LEAVE MODAL */}
        {showApplyLeaveModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900">Submit Leave Request</h3>
                <button
                  type="button"
                  onClick={() => setShowApplyLeaveModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleApplyLeave} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Leave Type</label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                  >
                    <option value="Casual Leave">Casual Leave (CL)</option>
                    <option value="Sick Leave">Sick Leave (SL)</option>
                    <option value="Earned Leave">Earned Leave (EL)</option>
                    <option value="Unpaid Leave">Unpaid Leave</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">From Date</label>
                    <input
                      type="date"
                      value={leaveFrom}
                      onChange={(e) => setLeaveFrom(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">To Date</label>
                    <input
                      type="date"
                      value={leaveTo}
                      onChange={(e) => setLeaveTo(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for Leave</label>
                  <textarea
                    rows={3}
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Brief description of the leave..."
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    required
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowApplyLeaveModal(false)}
                    className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Submit Leave
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* UPLOAD DOCUMENT MODAL */}
        {showUploadDocModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900">Upload Employee Document</h3>
                <button
                  type="button"
                  onClick={() => setShowUploadDocModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleUploadDoc} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Document Title / File Name</label>
                  <input
                    type="text"
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    placeholder="e.g. Passport_Copy.pdf"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={newDocCategory}
                    onChange={(e) => setNewDocCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                  >
                    <option value="Identity Proof">Identity Proof</option>
                    <option value="Education">Educational Degree</option>
                    <option value="Tax Document">Tax Document</option>
                    <option value="HR Agreement">HR Agreement</option>
                    <option value="Medical Certificate">Medical Certificate</option>
                  </select>
                </div>

                <div className="p-4 border-2 border-dashed border-slate-200 rounded-2xl text-center bg-slate-50/50">
                  <FileCheck className="w-8 h-8 text-blue-600 mx-auto mb-1" />
                  <p className="text-xs font-bold text-slate-700">Choose file to upload</p>
                  <p className="text-[10px] text-slate-400">PDF, JPG, PNG up to 10MB</p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowUploadDocModal(false)}
                    className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Upload Document
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
