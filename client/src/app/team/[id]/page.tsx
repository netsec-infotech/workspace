'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Header from '@/components/Header';
import {
  ArrowLeft,
  User,
  Mail,
  Phone,
  Building,
  CreditCard,
  Briefcase,
  Calendar,
  Clock,
  MapPin,
  Lock,
  Shield,
  Eye,
  Edit2,
  Trash2,
  Settings,
  X,
  Check,
  ChevronDown,
} from 'lucide-react';

interface TeamMember {
  id: number;
  name: string;
  designation?: string;
  role: string;
  department: string;
  email: string;
  phone?: string;
  status: 'Active' | 'Inactive';
  joined_date?: string;
  avatar_img?: string | null;
  avatar_initials?: string;
  avatar_color?: string;
  employee_id?: string;
  reporting_manager?: string;
  bio?: string;
  access_level?: string;
  permissions?: string[] | string;
  employment_type?: string;
  location?: string;
  work_email?: string;
  additional_notes?: string;
}

export default function TeamMemberDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const memberId = params?.id as string;

  const [member, setMember] = useState<TeamMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [showEditModal, setShowEditModal] = useState(false);

  // Edit form state
  const [editFormData, setEditFormData] = useState({
    name: '',
    designation: '',
    role: 'Developer',
    department: 'Development',
    email: '',
    phone: '+91 98765 43210',
    status: 'Active' as 'Active' | 'Inactive',
    joined_date: '01 Aug 2024',
    employee_id: '',
    reporting_manager: '',
    bio: '',
    access_level: 'Standard User',
    employment_type: 'Full Time',
    location: 'Vadodara, Gujarat',
    work_email: '',
    additional_notes: '',
  });

  const fetchMember = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/team/${memberId}`);
      if (res.ok) {
        const data = await res.json();
        setMember(data);
        setEditFormData({
          name: data.name || '',
          designation: data.designation || '',
          role: data.role || 'Developer',
          department: data.department || 'Development',
          email: data.email || '',
          phone: data.phone || '+91 98765 43210',
          status: data.status || 'Active',
          joined_date: data.joined_date || '01 Aug 2024',
          employee_id: data.employee_id || '',
          reporting_manager: data.reporting_manager || '',
          bio: data.bio || '',
          access_level: data.access_level || 'Standard User',
          employment_type: data.employment_type || 'Full Time',
          location: data.location || 'Vadodara, Gujarat',
          work_email: data.work_email || '',
          additional_notes: data.additional_notes || '',
        });
      } else {
        setMember(null);
      }
    } catch (err) {
      console.error('Error fetching member details:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (memberId) {
      fetchMember();
    }
  }, [memberId]);

  // Delete member
  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this team member?')) return;
    try {
      const res = await fetch(`/api/team/${memberId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        router.push('/team');
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Update member
  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/team/${memberId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editFormData),
      });
      if (res.ok) {
        setShowEditModal(false);
        fetchMember();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const getRoleBadgeClass = (role: string) => {
    switch (role) {
      case 'Admin':
        return 'bg-purple-100 text-purple-700';
      case 'Developer':
        return 'bg-sky-100 text-sky-700';
      case 'Designer':
        return 'bg-rose-100 text-rose-700';
      case 'Analyst':
        return 'bg-amber-100 text-amber-700';
      case 'IT Support':
        return 'bg-emerald-100 text-emerald-700';
      case 'Sales':
        return 'bg-pink-100 text-pink-700';
      case 'HR':
        return 'bg-purple-100 text-purple-700';
      case 'Tester':
        return 'bg-indigo-100 text-indigo-700';
      case 'Content':
        return 'bg-teal-100 text-teal-700';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };

  // Parse permissions
  const parsedPermissions: string[] = React.useMemo(() => {
    if (!member?.permissions) {
      return [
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
    }
    if (Array.isArray(member.permissions)) return member.permissions;
    try {
      const p = JSON.parse(member.permissions);
      if (Array.isArray(p)) return p;
    } catch {
      // fallback
    }
    return [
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
  }, [member?.permissions]);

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

  if (!member) {
    return (
      <>
        <Header showSubheader={false} />
        <div className="p-8 text-center space-y-4">
          <p className="text-slate-600 font-semibold">Team member not found.</p>
          <Link
            href="/team"
            className="inline-block px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold"
          >
            Back to Team
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-6 md:p-8 space-y-6 max-w-[1700px] w-full mx-auto">
        {/* Top Header & Breadcrumbs */}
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
                Team Member Details
              </h1>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                View complete information about the team member.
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
            <span className="text-slate-900 font-semibold">View Team Member</span>
          </div>
        </div>

        {/* 2-Column Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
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
                    Personal and contact details of the team member.
                  </p>
                </div>
              </div>

              {/* Grid 2 cols x 3 rows */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-6">
                {/* Full Name */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Full Name
                    </span>
                    <span className="text-xs font-bold text-slate-900">
                      {member.name}
                    </span>
                  </div>
                </div>

                {/* Email Address */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Email Address
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      {member.email}
                    </span>
                  </div>
                </div>

                {/* Phone Number */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Phone Number
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      {member.phone || '+91 98765 43210'}
                    </span>
                  </div>
                </div>

                {/* Employee ID */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Employee ID
                    </span>
                    <span className="text-xs font-medium text-slate-700 font-mono">
                      {member.employee_id || 'EMP-001'}
                    </span>
                  </div>
                </div>

                {/* Department */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <Building className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Department
                    </span>
                    <span className="text-xs font-bold text-slate-900">
                      {member.department}
                    </span>
                  </div>
                </div>

                {/* Role */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Role
                    </span>
                    <span
                      className={`inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${getRoleBadgeClass(
                        member.role
                      )}`}
                    >
                      {member.role}
                    </span>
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
                    Employment and work related details.
                  </p>
                </div>
              </div>

              {/* Grid 2 cols x 3 rows */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-6">
                {/* Designation */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <Briefcase className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Designation
                    </span>
                    <span className="text-xs font-bold text-slate-900">
                      {member.designation || member.role}
                    </span>
                  </div>
                </div>

                {/* Joining Date */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Joining Date
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      {member.joined_date || '01 Aug 2024'}
                    </span>
                  </div>
                </div>

                {/* Employment Type */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Employment Type
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      {member.employment_type || 'Full Time'}
                    </span>
                  </div>
                </div>

                {/* Reporting Manager */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Reporting Manager
                    </span>
                    <span className="text-xs font-bold text-slate-900">
                      {member.reporting_manager || 'Rahul Patel'}
                    </span>
                  </div>
                </div>

                {/* Location */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Location
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      {member.location || 'Vadodara, Gujarat'}
                    </span>
                  </div>
                </div>

                {/* Work Email */}
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Work Email
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      {member.work_email || member.email}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. BIO */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-7 h-7 rounded-full bg-purple-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  3
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Bio</h3>
                  <p className="text-xs text-slate-400">About the team member.</p>
                </div>
              </div>

              <div className="p-4 bg-slate-50/70 rounded-xl">
                <p className="text-xs text-slate-600 leading-relaxed font-normal">
                  {member.bio ||
                    'Experienced project manager with a focus on delivering high-quality software solutions. Passionate about technology, team collaboration, and continuous learning.'}
                </p>
              </div>
            </div>

            {/* 4. PERMISSIONS & ACCESS */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  4
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Permissions &amp; Access</h3>
                  <p className="text-xs text-slate-400">
                    System access and module permissions.
                  </p>
                </div>
              </div>

              {/* Status & Access Level */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-slate-400">
                      Status
                    </span>
                    {member.status === 'Active' ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-600">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-600">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        Inactive
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-slate-50 text-slate-400 shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Access Level
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      {member.access_level || 'Admin'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Module Permissions */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <span className="text-[11px] font-semibold text-slate-700 block">
                  Module Permissions
                </span>
                <div className="flex flex-wrap gap-2 pt-1">
                  {parsedPermissions.map((moduleName) => (
                    <span
                      key={moduleName}
                      className="inline-block px-3 py-1 rounded-full text-xs font-medium bg-blue-50/80 text-blue-600 border border-blue-200/60 shadow-2xs"
                    >
                      {moduleName}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* ================= RIGHT COLUMN (4 COLS) ================= */}
          <div className="lg:col-span-4 space-y-6">
            {/* 1. PROFILE PHOTO CARD */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5 text-center">
              <div className="flex items-center gap-3 text-left">
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shadow-2xs">
                  <User className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Profile Photo</h3>
                </div>
              </div>

              {/* Big Photo / Avatar */}
              <div className="pt-2">
                {member.avatar_img ? (
                  <img
                    src={member.avatar_img}
                    alt={member.name}
                    className="w-28 h-28 rounded-full object-cover mx-auto border-4 border-slate-50 shadow-sm"
                  />
                ) : (
                  <div className="w-28 h-28 rounded-full bg-blue-600 text-white font-bold text-3xl flex items-center justify-center mx-auto border-4 border-slate-50 shadow-sm">
                    {member.name.substring(0, 2).toUpperCase()}
                  </div>
                )}

                <div className="mt-4 flex items-center justify-center gap-2">
                  <h2 className="text-base font-bold text-slate-900 tracking-tight">
                    {member.name}
                  </h2>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium ${getRoleBadgeClass(
                      member.role
                    )}`}
                  >
                    {member.role}
                  </span>
                </div>
                <p className="text-xs text-slate-400 font-medium mt-0.5">
                  {member.designation || member.role}
                </p>
              </div>
            </div>

            {/* 2. QUICK INFO */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-2xs">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Quick Info</h3>
                </div>
              </div>

              <div className="space-y-3 pt-2 text-xs">
                {/* Member Since */}
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2 text-slate-500">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>Member Since</span>
                  </div>
                  <span className="font-semibold text-slate-800">
                    {member.joined_date || '01 Aug 2024'}
                  </span>
                </div>

                {/* Status */}
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2 text-slate-500">
                    <Shield className="w-3.5 h-3.5 text-slate-400" />
                    <span>Status</span>
                  </div>
                  {member.status === 'Active' ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      Inactive
                    </span>
                  )}
                </div>

                {/* Last Updated */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-slate-500">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Last Updated</span>
                  </div>
                  <span className="font-semibold text-slate-800">
                    28 Sep 2026, 10:30 AM
                  </span>
                </div>
              </div>
            </div>

            {/* 3. ACTION CARD */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-2xs">
                  <Settings className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-xs">Action</h3>
                </div>
              </div>

              {/* 3 Icon-Only Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="p-2 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                  title="View / Print Profile"
                >
                  <Eye className="w-4 h-4" />
                </button>

                <Link
                  href={`/team/${memberId}/edit`}
                  className="p-2 rounded-lg text-blue-600 bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer"
                  title="Edit Member"
                >
                  <Edit2 className="w-4 h-4" />
                </Link>

                <button
                  type="button"
                  onClick={handleDelete}
                  className="p-2 rounded-lg text-rose-600 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                  title="Delete Member"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* EDIT MODAL */}
      {showEditModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-100 max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">Edit Team Member</h3>
              <button
                onClick={() => setShowEditModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdate} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editFormData.name}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, name: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Designation *</label>
                  <input
                    type="text"
                    required
                    value={editFormData.designation}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, designation: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Role *</label>
                  <select
                    value={editFormData.role}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, role: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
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
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Department *</label>
                  <select
                    value={editFormData.department}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, department: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="Management">Management</option>
                    <option value="Development">Development</option>
                    <option value="Design">Design</option>
                    <option value="Business">Business</option>
                    <option value="IT / Infrastructure">IT / Infrastructure</option>
                    <option value="Sales & Marketing">Sales & Marketing</option>
                    <option value="Human Resources">Human Resources</option>
                    <option value="Quality Assurance">Quality Assurance</option>
                    <option value="Marketing">Marketing</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Status</label>
                  <select
                    value={editFormData.status}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        status: e.target.value as 'Active' | 'Inactive',
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={editFormData.email}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, email: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Phone Number</label>
                  <input
                    type="text"
                    value={editFormData.phone}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, phone: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Reporting Manager</label>
                  <input
                    type="text"
                    value={editFormData.reporting_manager}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        reporting_manager: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Location</label>
                  <input
                    type="text"
                    value={editFormData.location}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, location: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Bio</label>
                <textarea
                  rows={3}
                  value={editFormData.bio}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, bio: e.target.value })
                  }
                  className="w-full p-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-none"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
