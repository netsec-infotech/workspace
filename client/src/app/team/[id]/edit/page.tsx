'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import {
  ArrowLeft,
  Mail,
  Phone,
  CreditCard,
  Building2,
  User,
  Briefcase,
  Calendar,
  MapPin,
  Clock,
  Lock,
  UploadCloud,
  FileText,
  Save,
  Camera,
  ChevronDown,
  Check,
} from 'lucide-react';

interface EditTeamMemberPageProps {
  params: {
    id: string;
  };
}

export default function EditTeamMemberPage({ params }: EditTeamMemberPageProps) {
  const router = useRouter();
  const memberId = params.id;

  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 1. Basic Information
  const [fullName, setFullName] = useState('Himanshu Chavda');
  const [email, setEmail] = useState('himanshu@netsecinfotech.com');
  const [phone, setPhone] = useState('+91 98765 43210');
  const [employeeId, setEmployeeId] = useState('EMP-001');
  const [department, setDepartment] = useState('Management');
  const [role, setRole] = useState('Admin');

  // 2. Work Information
  const [designation, setDesignation] = useState('Project Manager');
  const [reportingManager, setReportingManager] = useState('Rahul Patel');
  const [employmentType, setEmploymentType] = useState('Full Time');
  const [location, setLocation] = useState('Vadodara, Gujarat');
  const [joiningDate, setJoiningDate] = useState('01 Aug 2024');
  const [workEmail, setWorkEmail] = useState('himanshu.pm@netsecinfotech.com');

  // 3. Access & Permissions
  const [isActive, setIsActive] = useState(true);
  const [accessLevel, setAccessLevel] = useState('Admin');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([
    'Dashboard',
    'Team',
  ]);

  // 4. Profile Photo & Additional Info
  const [photoPreview, setPhotoPreview] = useState<string | null>(
    ''
  );
  const [bio, setBio] = useState(
    'Experienced project manager with a focus on delivering high-quality software solutions. Passionate about technology, team collaboration, and continuous learning.'
  );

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

  // Fetch Member Details
  useEffect(() => {
    const fetchMember = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/team/${memberId}`);
        if (res.ok) {
          const data = await res.json();
          if (data) {
            if (data.name) setFullName(data.name);
            if (data.email) setEmail(data.email);
            if (data.phone) setPhone(data.phone);
            if (data.employee_id) setEmployeeId(data.employee_id);
            if (data.department) setDepartment(data.department);
            if (data.role) setRole(data.role);
            if (data.designation) setDesignation(data.designation);
            if (data.reporting_manager) setReportingManager(data.reporting_manager);
            if (data.employment_type) setEmploymentType(data.employment_type);
            if (data.location) setLocation(data.location);
            if (data.joined_date) setJoiningDate(data.joined_date);
            if (data.work_email) setWorkEmail(data.work_email);
            if (data.status) setIsActive(data.status === 'Active');
            if (data.access_level) setAccessLevel(data.access_level);
            if (data.bio) setBio(data.bio);
            if (data.avatar_img) setPhotoPreview(data.avatar_img);

            if (data.permissions) {
              if (Array.isArray(data.permissions)) {
                setSelectedPermissions(data.permissions);
              } else if (typeof data.permissions === 'string') {
                try {
                  setSelectedPermissions(JSON.parse(data.permissions));
                } catch {
                  setSelectedPermissions(['Dashboard', 'Team']);
                }
              }
            }
          }
        }
      } catch (err) {
        console.error('Error fetching member:', err);
      } finally {
        setLoading(false);
      }
    };

    if (memberId) {
      fetchMember();
    }
  }, [memberId]);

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

    if (!fullName.trim()) {
      alert('Please enter full name');
      return;
    }
    if (!email.trim()) {
      alert('Please enter email address');
      return;
    }

    try {
      setIsSubmitting(true);

      const payload = {
        name: fullName,
        email: email,
        phone: phone,
        employee_id: employeeId || null,
        department: department,
        role: role,
        designation: designation || role,
        reporting_manager: reportingManager,
        bio: bio,
        status: isActive ? 'Active' : 'Inactive',
        access_level: accessLevel,
        permissions: selectedPermissions,
        joined_date: joiningDate,
        employment_type: employmentType,
        location: location,
        work_email: workEmail || null,
        avatar_img: photoPreview || null,
      };

      const res = await fetch(`/api/team/${memberId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        router.push('/team');
      } else {
        alert('Failed to update team member. Please check details.');
      }
    } catch (err) {
      console.error('Error updating team member:', err);
      alert('Network error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <>
        <Header showSubheader={false} />
        <div className="flex-1 flex items-center justify-center min-h-[500px]">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent"></div>
        </div>
      </>
    );
  }

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-6 md:p-8 space-y-6 max-w-[1700px] w-full mx-auto">
        {/* Top Header & Breadcrumbs matching screenshot */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/team"
              className="w-10 h-10 flex items-center justify-center rounded-2xl border border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs shrink-0"
              title="Back to Team"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Edit Team Member
              </h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Update team member details, role, department and permissions.
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 self-start sm:self-center">
            <Link href="/" className="hover:text-blue-600 transition-colors">
              Home
            </Link>
            <span>&gt;</span>
            <Link href="/team" className="hover:text-blue-600 transition-colors">
              Team
            </Link>
            <span>&gt;</span>
            <span className="text-slate-900 font-semibold">Edit Team Member</span>
          </div>
        </div>

        {/* Form Container: 2-Column Grid */}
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
                  <h3 className="font-bold text-slate-900 text-sm">Basic Information</h3>
                  <p className="text-xs text-slate-400">
                    Update team member's basic details.
                  </p>
                </div>
              </div>

              {/* Grid 2 cols */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6">
                {/* Full Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      placeholder="Himanshu Chavda"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Email Address */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      placeholder="himanshu@netsecinfotech.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Phone Number */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      placeholder="+91 98765 43210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Employee ID */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Employee ID <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <div className="relative">
                    <CreditCard className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="EMP-001"
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs font-mono"
                    />
                  </div>
                </div>

                {/* Department */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Department <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="Management">Management</option>
                      <option value="Development">Development</option>
                      <option value="Design">Design</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Cyber Security">Cyber Security</option>
                      <option value="Finance">Finance</option>
                      <option value="HR">HR</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Role */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Role <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="Admin">Admin</option>
                      <option value="Developer">Developer</option>
                      <option value="Designer">Designer</option>
                      <option value="Analyst">Analyst</option>
                      <option value="IT Support">IT Support</option>
                      <option value="Sales">Sales</option>
                      <option value="HR">HR</option>
                      <option value="Tester">Tester</option>
                      <option value="Content">Content</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>

            {/* 2. WORK INFORMATION */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  2
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Work Information</h3>
                  <p className="text-xs text-slate-400">
                    Update work related details.
                  </p>
                </div>
              </div>

              {/* Grid 2 cols */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6">
                {/* Designation */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Designation <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      placeholder="Project Manager"
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Reporting Manager */}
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
                      <option value="Amit Joshi">Amit Joshi</option>
                      <option value="Neha Sharma">Neha Sharma</option>
                      <option value="None">None</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Employment Type */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Employment Type
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={employmentType}
                      onChange={(e) => setEmploymentType(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="Full Time">Full Time</option>
                      <option value="Part Time">Part Time</option>
                      <option value="Contract">Contract</option>
                      <option value="Intern">Intern</option>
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

                {/* Joining Date */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Joining Date <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="01 Aug 2024"
                      value={joiningDate}
                      onChange={(e) => setJoiningDate(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Work Email */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Work Email <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      placeholder="himanshu.pm@netsecinfotech.com"
                      value={workEmail}
                      onChange={(e) => setWorkEmail(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. ACCESS & PERMISSIONS */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  3
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Access &amp; Permissions</h3>
                  <p className="text-xs text-slate-400">
                    Update system access and module permissions.
                  </p>
                </div>
              </div>

              {/* Status Toggle & Access Level Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 items-center pt-1">
                {/* Status Toggle */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">Status</label>
                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsActive(!isActive)}
                      className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                        isActive ? 'bg-blue-600' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                          isActive ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                    <div>
                      <span className="text-xs font-bold text-slate-900 block leading-none">
                        {isActive ? 'Active' : 'Inactive'}
                      </span>
                      <span className="text-[11px] text-slate-400 block mt-0.5">
                        Team member can log in and access the system
                      </span>
                    </div>
                  </div>
                </div>

                {/* Access Level */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Access Level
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
                      <option value="Read Only">Read Only</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Module Permissions Checkbox Grid */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100">
                <label className="text-xs font-semibold text-slate-700 block">
                  Module Permissions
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
            {/* 1. PROFILE PHOTO CARD */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5 text-center">
              <div className="flex items-center gap-3 text-left">
                <div className="w-7 h-7 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shadow-2xs">
                  <User className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Profile Photo</h3>
                  <p className="text-[11px] text-slate-400">Update profile photo for the team member.</p>
                </div>
              </div>

              {/* Avatar circle preview with camera badge */}
              <div className="pt-2 flex justify-center">
                <div className="relative inline-block">
                  {photoPreview ? (
                    <img
                      src={photoPreview}
                      alt={fullName}
                      className="w-28 h-28 rounded-full object-cover border-4 border-slate-50 shadow-md"
                    />
                  ) : (
                    <div className="w-28 h-28 rounded-full bg-blue-600 text-white font-bold text-3xl flex items-center justify-center border-4 border-slate-50 shadow-md">
                      {fullName.substring(0, 2).toUpperCase()}
                    </div>
                  )}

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

              {/* Upload Box */}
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

            {/* 2. ADDITIONAL INFORMATION */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-2xs">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Additional Information</h3>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <span>Bio <span className="text-slate-400 font-normal">(Optional)</span></span>
                </label>
                <textarea
                  rows={4}
                  maxLength={300}
                  placeholder="Experienced project manager with a focus on delivering high-quality software solutions..."
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full p-3 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none shadow-2xs leading-relaxed"
                />
                <div className="text-right text-[11px] text-slate-400 font-mono">
                  {bio.length}/300
                </div>
              </div>
            </div>

            {/* ACTION BUTTONS (Cancel & Update Team Member) */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <Link
                href="/team"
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
                    <span>Updating...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Update Team Member</span>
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
