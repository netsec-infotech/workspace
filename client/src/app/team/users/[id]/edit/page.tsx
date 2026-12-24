'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Building,
  Briefcase,
  Calendar,
  Clock,
  MapPin,
  Shield,
  ShieldCheck,
  Crown,
  Settings,
  Users,
  UserCheck,
  BarChart3,
  CheckCircle2,
  AlertCircle,
  Upload,
  ChevronRight,
  Sparkles,
  Save,
  X,
  FileText,
} from 'lucide-react';

interface RoleItem {
  id?: number | string;
  name: string;
  description?: string;
  icon_type?: string;
  permissions?: Record<string, any>;
  status?: string;
}

const ALL_SYSTEM_MODULES = [
  { id: 'dashboard', name: 'Dashboard' },
  { id: 'dashboard_analytics', name: 'Dashboard Analytics' },
  { id: 'hrms', name: 'HRMS Overview' },
  { id: 'employees', name: 'Employees Directory' },
  { id: 'attendance', name: 'Attendance Management' },
  { id: 'leave', name: 'Leave Tracker' },
  { id: 'payroll', name: 'Payroll' },
  { id: 'performance', name: 'Performance' },
  { id: 'recruitment', name: 'Recruitment' },
  { id: 'services', name: 'Services' },
  { id: 'services_categories', name: 'Service Categories' },
  { id: 'service_visits', name: 'Service Visits' },
  { id: 'service_reports', name: 'Service Reports' },
  { id: 'clients', name: 'Clients' },
  { id: 'client_groups', name: 'Client Groups' },
  { id: 'projects', name: 'Projects' },
  { id: 'project_board', name: 'Project Board' },
  { id: 'project_milestones', name: 'Milestones' },
  { id: 'invoices', name: 'Invoices' },
  { id: 'expenses', name: 'Expenses' },
  { id: 'payments', name: 'Payments' },
  { id: 'team_create', name: 'Create Team' },
  { id: 'tasks', name: 'Assign Task' },
  { id: 'my_tasks', name: 'My Tasks' },
  { id: 'team_view', name: 'Team View' },
  { id: 'team_chat', name: 'Team Chat' },
  { id: 'users_roles', name: 'Users & Roles' },
  { id: 'calendar', name: 'Calendar' },
  { id: 'reports_analytics', name: 'Reports & Analytics' },
  { id: 'documents', name: 'Documents' },
  { id: 'policies', name: 'Policies' },
  { id: 'settings_company', name: 'Company Settings' },
  { id: 'settings_security', name: 'Security & Access' },
];

export default function EditUserPage() {
  const params = useParams();
  const router = useRouter();
  const userId = (params?.id as string) || '1';

  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);

  // Form State - Step 1: Basic Information (NO AUTO FILL)
  const [fullName, setFullName] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [dob, setDob] = useState('15 Jan 1995');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [profilePhoto, setProfilePhoto] = useState(
    ''
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [sendCredentialsViaEmail, setSendCredentialsViaEmail] = useState(false);

  // Step 2: Role Selection
  const [roles, setRoles] = useState<RoleItem[]>([
    {
      name: 'Super Admin',
      description: 'Full system access, can manage company settings, billing, users & permissions',
      icon_type: 'crown',
      status: 'Active',
    },
    {
      name: 'Admin',
      description: 'Administrative access, cannot alter company billing or sensitive owner credentials',
      icon_type: 'settings',
      status: 'Active',
    },
    {
      name: 'HR Manager',
      description: 'Full HRMS access: employees, attendance, payroll, leave requests & recruitment',
      icon_type: 'users',
      status: 'Active',
    },
    {
      name: 'Team Lead',
      description: 'Project management, task assignments, milestone reviews & team view',
      icon_type: 'user-check',
      status: 'Active',
    },
    {
      name: 'Finance Manager',
      description: 'Finance suite: invoices, expenses, revenue analytics, vouchers & statements',
      icon_type: 'bar-chart',
      status: 'Active',
    },
    {
      name: 'Employee',
      description: 'Standard self-service workspace: profile, check-in, leaves & daily tasks',
      icon_type: 'user',
      status: 'Active',
    },
  ]);
  const [selectedRole, setSelectedRole] = useState('Employee');
  const [selectedModules, setSelectedModules] = useState<string[]>([]);

  // Step 3: Employment Details
  const [employeeId, setEmployeeId] = useState('');
  const [department, setDepartment] = useState('Development');
  const [designation, setDesignation] = useState('Software Developer');
  const [reportingManager, setReportingManager] = useState('Himanshu Chavda');
  const [joiningDate, setJoiningDate] = useState('15 Jan 2024');
  const [employmentType, setEmploymentType] = useState('Full Time');
  const [workLocation, setWorkLocation] = useState('Head Office');
  const [shift, setShift] = useState('General');
  const [userStatus, setUserStatus] = useState<'Active' | 'Inactive'>('Active');
  const [workEmail, setWorkEmail] = useState('');
  const [extension, setExtension] = useState('');
  const [notes, setNotes] = useState('');

  // Password matching validation
  const isPasswordMatch = !password || password.trim() === confirmPassword.trim();

  const getRoleCardIcon = (name: string, iconType?: string) => {
    if (name === 'Super Admin' || iconType === 'crown') {
      return { Icon: Crown, bg: 'bg-amber-50 text-amber-600 border border-amber-200' };
    }
    if (name === 'Admin' || name === 'Administrator' || iconType === 'settings') {
      return { Icon: Settings, bg: 'bg-purple-50 text-purple-600 border border-purple-200' };
    }
    if (name === 'HR Manager' || iconType === 'users') {
      return { Icon: Users, bg: 'bg-violet-50 text-violet-600 border border-violet-200' };
    }
    if (name === 'Team Lead' || name === 'Department Manager' || iconType === 'user-check') {
      return { Icon: UserCheck, bg: 'bg-teal-50 text-teal-600 border border-teal-200' };
    }
    if (name === 'Finance Manager' || iconType === 'bar-chart') {
      return { Icon: BarChart3, bg: 'bg-amber-50 text-amber-600 border border-amber-200' };
    }
    return { Icon: Shield, bg: 'bg-blue-50 text-blue-600 border border-blue-200' };
  };

  const handleRoleSelect = (roleName: string) => {
    setSelectedRole(roleName);
    const found = roles.find((r) => r.name.toLowerCase() === roleName.toLowerCase());
    if (found) {
      if (found.name === 'Super Admin') {
        setSelectedModules(ALL_SYSTEM_MODULES.map((m) => m.id));
        return;
      }
      if (found.permissions) {
        const p = found.permissions;
        const ids = Object.keys(p).filter((k) => p[k]?.view);
        if (ids.length > 0) {
          setSelectedModules(ids);
          return;
        }
      }
    }

    if (roleName === 'Super Admin') {
      setSelectedModules(ALL_SYSTEM_MODULES.map((m) => m.id));
    } else if (roleName === 'Admin' || roleName === 'Administrator') {
      setSelectedModules([
        'dashboard',
        'dashboard_analytics',
        'services',
        'services_categories',
        'service_visits',
        'service_reports',
        'clients',
        'client_groups',
        'projects',
        'project_board',
        'project_milestones',
        'employees',
        'attendance',
        'leave',
        'documents',
        'policies',
        'users_roles',
        'team_create',
        'tasks',
        'my_tasks',
        'team_view',
        'team_chat',
        'calendar',
        'reports_analytics',
        'settings_company',
        'settings_security',
      ]);
    } else if (roleName === 'HR Manager') {
      setSelectedModules([
        'dashboard',
        'hrms',
        'employees',
        'attendance',
        'leave',
        'payroll',
        'performance',
        'recruitment',
        'documents',
        'policies',
        'reports_analytics',
      ]);
    } else if (roleName === 'Team Lead') {
      setSelectedModules([
        'dashboard',
        'projects',
        'project_board',
        'employees',
        'attendance',
        'leave',
        'performance',
        'tasks',
        'my_tasks',
        'team_view',
        'team_chat',
        'calendar',
      ]);
    } else if (roleName === 'Finance Manager') {
      setSelectedModules([
        'dashboard',
        'invoices',
        'expenses',
        'payments',
        'reports_analytics',
      ]);
    } else {
      setSelectedModules([
        'dashboard',
        'attendance',
        'leave',
        'documents',
        'tasks',
        'my_tasks',
        'calendar',
      ]);
    }
  };

  // Fetch initial User data
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);

        try {
          const roleRes = await fetch('/api/auth/roles');
          if (roleRes.ok) {
            const roleData = await roleRes.json();
            if (Array.isArray(roleData) && roleData.length > 0) {
              setRoles(roleData);
            }
          }
        } catch (e) {
          // ignore
        }

        let userData: any = null;
        const res = await fetch(`/api/auth/users/${userId}`);
        if (res.ok) {
          userData = await res.json();
        } else {
          const allRes = await fetch('/api/auth/users');
          if (allRes.ok) {
            const list = await allRes.json();
            userData = list.find((u: any) => String(u.id) === String(userId) || u.employee_id === userId);
          }
        }

        if (userData) {
          setFullName(userData.name || '');
          setEmailAddress(userData.email || '');
          setUsername(userData.username || (userData.email ? userData.email.split('@')[0] : ''));
          setPhoneNumber(userData.phone || '98765 43210');
          setEmployeeId(userData.employee_id || userData.employeeId || `EMP-${String(userData.id).padStart(4, '0')}`);
          setSelectedRole(userData.role || 'Employee');
          setDepartment(userData.department || 'Development');
          setDesignation(userData.designation || userData.role || 'Software Developer');
          setUserStatus(userData.status === 'Inactive' ? 'Inactive' : 'Active');
          setWorkLocation(userData.location || 'Head Office');
          if (userData.avatar_img) setProfilePhoto(userData.avatar_img);

          if (userData.role?.toLowerCase() === 'super admin') {
            setSelectedModules(ALL_SYSTEM_MODULES.map((m) => m.id));
          } else if (Array.isArray(userData.permissions)) {
            setSelectedModules(userData.permissions);
          } else if (userData.permissions && typeof userData.permissions === 'object') {
            setSelectedModules(Object.keys(userData.permissions).filter((k) => (userData.permissions as any)[k]?.view));
          } else {
            handleRoleSelect(userData.role || 'Employee');
          }
        }
      } catch (err) {
        console.error('Error loading edit user data:', err);
        showGlobalToast('Error', 'Failed to load user data.', 'error');
      } finally {
        setLoading(false);
      }
    }

    if (userId) {
      loadData();
    }
  }, [userId]);

  const handleSaveUpdate = async () => {
    if (!fullName.trim() || !emailAddress.trim()) {
      showGlobalToast('Required', 'Name and Email are required', 'warning');
      return;
    }

    if (password.trim() && password !== confirmPassword) {
      showGlobalToast('Password Mismatch', 'Both passwords must match', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const payload: any = {
        name: fullName.trim(),
        username: username.trim(),
        email: emailAddress.trim(),
        employee_id: employeeId.trim(),
        role: selectedRole,
        designation: designation || selectedRole,
        department,
        phone: phoneNumber,
        location: workLocation,
        status: userStatus,
        permissions: selectedModules,
        avatar_img: profilePhoto,
      };

      if (password.trim()) {
        payload.password = password.trim();
      }

      const res = await fetch(`/api/auth/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.details || 'Failed to update user in database');
      }

      showGlobalToast('User Updated', `User "${fullName}" updated successfully!`, 'success');
      setTimeout(() => {
        router.push(`/team/users/${userId}`);
      }, 800);
    } catch (err: any) {
      console.error('Error saving user update:', err);
      showGlobalToast('Error', err.message || 'Failed to update user on server', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleProceedToStep2 = () => {
    if (password.trim() && password.trim() !== confirmPassword.trim()) {
      showGlobalToast('Password Mismatch', 'Both passwords must be identical before continuing.', 'error');
      return;
    }
    setCurrentStep(2);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC]">
        <Header />
        <div className="flex flex-col items-center justify-center h-[70vh] gap-3">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm font-semibold text-slate-600">Loading user editor...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <Header />

      {/* FULL-WIDTH ENTERPRISE CONTAINER MATCHING MAIN PAGES */}
      <main className="p-4 sm:p-6 lg:p-8 space-y-6 w-full max-w-[1720px] mx-auto font-sans">
        {/* Top Header Bar & Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400 mb-1">
              <Link href="/team" className="hover:text-blue-600 transition-colors">
                Users &amp; Roles
              </Link>
              <span>&gt;</span>
              <Link href={`/team/users/${userId}`} className="hover:text-blue-600 transition-colors">
                {fullName || 'User'}
              </Link>
              <span>&gt;</span>
              <span className="text-blue-600 font-semibold">Edit User</span>
            </div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Edit User: {fullName}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold font-mono bg-blue-50 text-blue-700 border border-blue-200">
                {employeeId || `ID: ${userId}`}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              Update user account details, assign role and page permissions, security credentials and employment parameters.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <Link
              href={`/team/users/${userId}`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Cancel &amp; Return</span>
            </Link>

            <button
              type="button"
              onClick={handleSaveUpdate}
              disabled={isSaving}
              className="inline-flex items-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer"
            >
              {isSaving ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* STEPPER BAR (4 Steps) - FULL WIDTH CARD */}
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Step 1 */}
            <div
              onClick={() => setCurrentStep(1)}
              className={`flex items-center gap-3 cursor-pointer transition-all ${
                currentStep === 1
                  ? 'opacity-100'
                  : currentStep > 1
                  ? 'opacity-90'
                  : 'opacity-50 hover:opacity-80'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                  currentStep === 1
                    ? 'bg-[#155EEF] text-white shadow-xs'
                    : currentStep > 1
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {currentStep > 1 ? <Check className="w-4 h-4" /> : '1'}
              </div>
              <div>
                <span className="text-xs font-bold text-slate-900 block leading-tight">
                  Basic Information
                </span>
                <span className="text-[11px] text-slate-400 block">
                  Personal &amp; account details
                </span>
              </div>
            </div>

            {/* Step 2 */}
            <div
              onClick={() => setCurrentStep(2)}
              className={`flex items-center gap-3 cursor-pointer transition-all ${
                currentStep === 2
                  ? 'opacity-100'
                  : currentStep > 2
                  ? 'opacity-90'
                  : 'opacity-50 hover:opacity-80'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                  currentStep === 2
                    ? 'bg-[#155EEF] text-white shadow-xs'
                    : currentStep > 2
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {currentStep > 2 ? <Check className="w-4 h-4" /> : '2'}
              </div>
              <div>
                <span className="text-xs font-bold text-slate-900 block leading-tight">
                  Role
                </span>
                <span className="text-[11px] text-slate-400 block">
                  Select role &amp; page permissions
                </span>
              </div>
            </div>

            {/* Step 3 */}
            <div
              onClick={() => setCurrentStep(3)}
              className={`flex items-center gap-3 cursor-pointer transition-all ${
                currentStep === 3
                  ? 'opacity-100'
                  : currentStep > 3
                  ? 'opacity-90'
                  : 'opacity-50 hover:opacity-80'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                  currentStep === 3
                    ? 'bg-[#155EEF] text-white shadow-xs'
                    : currentStep > 3
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {currentStep > 3 ? <Check className="w-4 h-4" /> : '3'}
              </div>
              <div>
                <span className="text-xs font-bold text-slate-900 block leading-tight">
                  Employment Details
                </span>
                <span className="text-[11px] text-slate-400 block">
                  Department, designation, etc.
                </span>
              </div>
            </div>

            {/* Step 4 */}
            <div
              onClick={() => setCurrentStep(4)}
              className={`flex items-center gap-3 cursor-pointer transition-all ${
                currentStep === 4 ? 'opacity-100' : 'opacity-50 hover:opacity-80'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                  currentStep === 4
                    ? 'bg-[#155EEF] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                4
              </div>
              <div>
                <span className="text-xs font-bold text-slate-900 block leading-tight">
                  Review &amp; Update
                </span>
                <span className="text-[11px] text-slate-400 block">Verify information &amp; save</span>
              </div>
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        {/* STEP 1: BASIC INFORMATION (NO AUTO-FILL) */}
        {/* ======================================================== */}
        {currentStep === 1 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Card 1: Personal Information */}
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <User className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Personal Information</h3>
                  <p className="text-xs text-slate-400">
                    Update user&apos;s basic details and contact information
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Inputs Left (8 cols) */}
                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Full Name */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Enter full name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* Email Address */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Email Address <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        placeholder="Enter email address"
                        value={emailAddress}
                        onChange={(e) => setEmailAddress(e.target.value)}
                        className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* Phone Number */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Phone Number <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex gap-2">
                      <span className="inline-flex items-center px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600">
                        +91
                      </span>
                      <input
                        type="text"
                        placeholder="98765 43210"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* Date of Birth */}
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Date of Birth
                    </label>
                    <div className="relative">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Select date of birth"
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Profile Photo Upload Box (4 cols) */}
                <div className="lg:col-span-4 flex flex-col items-center justify-center p-5 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 hover:bg-slate-50 transition-colors text-center">
                  {profilePhoto ? (
                    <div className="relative mb-2">
                      <img
                        src={profilePhoto}
                        alt="Avatar"
                        className="w-16 h-16 rounded-full object-cover ring-2 ring-blue-500/20"
                      />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-2">
                      <Upload className="w-5 h-5 text-blue-600" />
                    </div>
                  )}
                  <span className="text-xs font-bold text-slate-700">Profile Photo</span>
                  <span className="text-[10px] text-slate-400 mt-0.5">JPG, PNG (Max 2MB)</span>
                </div>
              </div>

              {/* Gender, Department, Designation Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                {/* Gender */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-2">
                    Gender
                  </label>
                  <div className="flex items-center gap-2">
                    {(['Male', 'Female', 'Other'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGender(g)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                          gender === g
                            ? 'bg-blue-50 border-blue-600 text-blue-700'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Department */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Department <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="Development">Development</option>
                    <option value="HR">HR</option>
                    <option value="Backend Team">Backend Team</option>
                    <option value="Finance">Finance</option>
                    <option value="Marketing">Marketing</option>
                    <option value="Operations">Operations</option>
                  </select>
                </div>

                {/* Designation */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Designation <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="Software Developer">Software Developer</option>
                    <option value="Lead Solution Architect">Lead Solution Architect</option>
                    <option value="HR Lead">HR Lead</option>
                    <option value="Senior Backend Engineer">Senior Backend Engineer</option>
                    <option value="Finance Head">Finance Head</option>
                    <option value="Operations Lead">Operations Lead</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Card 2: Account Access */}
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Lock className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Account Access</h3>
                  <p className="text-xs text-slate-400">
                    Set login credentials for the user (leave password empty to keep existing password)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Username */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Username <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Enter username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    New Password <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Leave blank to keep current"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`w-full pl-10 pr-9 py-2 bg-slate-50 border rounded-xl text-xs font-medium text-slate-700 focus:outline-none ${
                        password && confirmPassword && !isPasswordMatch
                          ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20'
                          : password && confirmPassword && isPasswordMatch
                          ? 'border-emerald-400 ring-1 ring-emerald-100 bg-emerald-50/20'
                          : 'border-slate-200 focus:border-blue-500'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      placeholder="Confirm new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className={`w-full pl-10 pr-9 py-2 bg-slate-50 border rounded-xl text-xs font-medium text-slate-700 focus:outline-none ${
                        password && confirmPassword && !isPasswordMatch
                          ? 'border-rose-400 ring-2 ring-rose-100 bg-rose-50/20'
                          : password && confirmPassword && isPasswordMatch
                          ? 'border-emerald-400 ring-1 ring-emerald-100 bg-emerald-50/20'
                          : 'border-slate-200 focus:border-blue-500'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Live Password Status */}
                {password && confirmPassword && (
                  <div className="sm:col-span-3">
                    {isPasswordMatch ? (
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 bg-emerald-50/80 px-3 py-1.5 rounded-xl border border-emerald-200 w-fit">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Passwords match successfully.</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-600 bg-rose-50/80 px-3 py-1.5 rounded-xl border border-rose-200 w-fit">
                        <X className="w-3.5 h-3.5 text-rose-600" />
                        <span>Passwords do not match. Both passwords must be identical.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Checkbox: Send credentials via email */}
              <div className="flex items-start gap-2.5 pt-2">
                <input
                  type="checkbox"
                  id="sendEmail"
                  checked={sendCredentialsViaEmail}
                  onChange={(e) => setSendCredentialsViaEmail(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-0 cursor-pointer"
                />
                <div>
                  <label
                    htmlFor="sendEmail"
                    className="text-xs font-semibold text-slate-800 cursor-pointer block"
                  >
                    Send updated credentials to user via email
                  </label>
                  <p className="text-[11px] text-slate-400">
                    User will receive notification of modified profile details.
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Navigation */}
            <div className="flex items-center justify-between pt-2">
              <Link
                href={`/team/users/${userId}`}
                className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all"
              >
                Cancel
              </Link>
              <button
                type="button"
                onClick={handleProceedToStep2}
                disabled={password.trim().length > 0 && !isPasswordMatch}
                className="inline-flex items-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                <span>Next: Role</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* STEP 2: ROLE SELECTION */}
        {/* ======================================================== */}
        {currentStep === 2 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Select Role</h3>
                    <p className="text-xs text-slate-400">
                      Select a role from the Role management list. Module and page permissions are applied automatically.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200/60 self-start sm:self-auto">
                  {roles.length} Roles Available
                </span>
              </div>

              {/* Grid of Dynamic Roles */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
                {roles.map((role) => {
                  const isSelected = selectedRole === role.name;
                  const { Icon, bg } = getRoleCardIcon(role.name, role.icon_type);
                  const permittedCount =
                    role.name === 'Super Admin'
                      ? ALL_SYSTEM_MODULES.length
                      : Object.keys(role.permissions || {}).filter((k) => role.permissions?.[k]?.view).length ||
                        (role.name === 'Admin' ? 24 : role.name === 'HR Manager' ? 11 : 7);

                  return (
                    <div
                      key={role.id || role.name}
                      onClick={() => handleRoleSelect(role.name)}
                      className={`flex items-start gap-3.5 p-4 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/30 ring-2 ring-blue-500/20 shadow-xs'
                          : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${bg}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-900 truncate block leading-tight">
                            {role.name}
                          </span>
                          <div
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-300'
                            }`}
                          >
                            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white"></div>}
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-400 block mt-1 line-clamp-2">
                          {role.description || 'Access defined by role'}
                        </span>
                        <div className="mt-2.5 flex items-center gap-2">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            {permittedCount} pages access
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-600">
                            {role.status || 'Active'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Active Selection Banner */}
              <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/60 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="text-slate-700">
                    Selected Role: <strong className="text-blue-900 font-bold">{selectedRole}</strong> with <strong className="text-blue-900 font-bold">{selectedModules.length} permitted pages</strong>.
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  Configured in Role Management
                </span>
              </div>
            </div>

            {/* Bottom Navigation */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                className="inline-flex items-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
              >
                <span>Next: Employment Details</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* STEP 3: EMPLOYMENT DETAILS */}
        {/* ======================================================== */}
        {currentStep === 3 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-2xs space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Briefcase className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Employment Information</h3>
                  <p className="text-xs text-slate-400">
                    Add employment and reporting details
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Employee ID */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Employee ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>

                {/* Department */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Department <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="Development">Development</option>
                    <option value="HR">HR</option>
                    <option value="Backend Team">Backend Team</option>
                    <option value="Finance">Finance</option>
                    <option value="Marketing">Marketing</option>
                    <option value="Operations">Operations</option>
                  </select>
                </div>

                {/* Designation */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Designation <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="Software Developer">Software Developer</option>
                    <option value="Lead Solution Architect">Lead Solution Architect</option>
                    <option value="HR Lead">HR Lead</option>
                    <option value="Senior Backend Engineer">Senior Backend Engineer</option>
                    <option value="Finance Head">Finance Head</option>
                    <option value="Operations Lead">Operations Lead</option>
                  </select>
                </div>

                {/* Reporting Manager */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Reporting Manager
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={reportingManager}
                      onChange={(e) => setReportingManager(e.target.value)}
                      className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="Rahul Patel">Rahul Patel</option>
                      <option value="Himanshu Chavda">Himanshu Chavda</option>
                      <option value="Neha Sharma">Neha Sharma</option>
                      <option value="Karan Shah">Karan Shah</option>
                    </select>
                  </div>
                </div>

                {/* Joining Date */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Joining Date <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={joiningDate}
                      onChange={(e) => setJoiningDate(e.target.value)}
                      className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Employment Type */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Employment Type
                  </label>
                  <select
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="Full Time">Full Time</option>
                    <option value="Part Time">Part Time</option>
                    <option value="Contract">Contract</option>
                    <option value="Intern">Intern</option>
                  </select>
                </div>

                {/* Work Location */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Work Location
                  </label>
                  <div className="relative">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={workLocation}
                      onChange={(e) => setWorkLocation(e.target.value)}
                      className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="Head Office">Head Office</option>
                      <option value="Regional Office">Regional Office</option>
                      <option value="Remote">Remote</option>
                      <option value="Hybrid">Hybrid</option>
                    </select>
                  </div>
                </div>

                {/* Shift */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Shift
                  </label>
                  <div className="relative">
                    <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={shift}
                      onChange={(e) => setShift(e.target.value)}
                      className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="General">General (09:00 - 06:00)</option>
                      <option value="Morning">Morning (08:00 - 05:00)</option>
                      <option value="Evening">Evening (01:00 - 10:00)</option>
                    </select>
                  </div>
                </div>

                {/* Status */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-2">
                    Status
                  </label>
                  <div className="flex items-center gap-2">
                    {(['Active', 'Inactive'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setUserStatus(st)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                          userStatus === st
                            ? st === 'Active'
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                              : 'bg-rose-50 border-rose-500 text-rose-700'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            st === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        ></span>
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Optional Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Work Email (Optional)
                  </label>
                  <input
                    type="email"
                    placeholder="Enter work email"
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Extension (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Enter extension number"
                    value={extension}
                    onChange={(e) => setExtension(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Add any additional notes about this user..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>
            </div>

            {/* Bottom Navigation */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(4)}
                className="inline-flex items-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-all cursor-pointer"
              >
                <span>Next: Review &amp; Create</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* STEP 4: REVIEW & UPDATE */}
        {/* ======================================================== */}
        {currentStep === 4 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column (7 cols) */}
              <div className="lg:col-span-7 space-y-4">
                {/* Personal Information */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-blue-600" />
                      <h4 className="text-xs font-bold text-slate-900">Personal Information</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>

                  <div className="flex items-center gap-4 py-1">
                    <img
                      src={profilePhoto}
                      alt="Avatar"
                      className="w-12 h-12 rounded-full object-cover ring-2 ring-slate-100"
                    />
                    <div>
                      <span className="font-bold text-slate-900 text-sm block">
                        {fullName}
                      </span>
                      <span className="text-xs text-slate-500 block">{emailAddress}</span>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                        <span>+91 {phoneNumber}</span>
                        <span>•</span>
                        <span>{gender}</span>
                        <span>•</span>
                        <span>{dob}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Account Access */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-blue-600" />
                      <h4 className="text-xs font-bold text-slate-900">Account Access</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Username</span>
                      <span className="font-semibold text-slate-800">@{username}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Send credentials</span>
                      <span className="font-semibold text-slate-800">
                        {sendCredentialsViaEmail ? 'Yes' : 'No'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Password</span>
                      <span className="font-mono text-slate-800 font-semibold tracking-wider">
                        {password ? '••••••••••• (Changed)' : '••••••••••• (Existing)'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Employment Details */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-blue-600" />
                      <h4 className="text-xs font-bold text-slate-900">Employment Details</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(3)}
                      className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Employee ID</span>
                      <span className="font-mono font-semibold text-slate-800">{employeeId}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Department</span>
                      <span className="font-semibold text-slate-800">{department}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Designation</span>
                      <span className="font-semibold text-slate-800">{designation}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Reporting Manager</span>
                      <span className="font-semibold text-slate-800">{reportingManager}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Joining Date</span>
                      <span className="font-semibold text-slate-800">{joiningDate}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Employment Type</span>
                      <span className="font-semibold text-slate-800">{employmentType}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Work Location</span>
                      <span className="font-semibold text-slate-800">{workLocation}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Shift</span>
                      <span className="font-semibold text-slate-800">{shift}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Status</span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          userStatus === 'Active' ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            userStatus === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        ></span>
                        {userStatus}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Additional Information */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-blue-600" />
                      <h4 className="text-xs font-bold text-slate-900">Additional Information</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(3)}
                      className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Work Email</span>
                      <span className="font-medium text-slate-700">
                        {workEmail || 'Not specified'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Extension</span>
                      <span className="font-medium text-slate-700">
                        {extension || 'Not specified'}
                      </span>
                    </div>
                  </div>
                  {notes && (
                    <div className="pt-2 text-xs">
                      <span className="text-slate-400 block text-[11px]">Notes</span>
                      <p className="text-slate-600 mt-0.5">{notes}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Role Summary (5 cols) */}
              <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-bold text-slate-900">Role</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentStep(2)}
                    className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                </div>

                <div className="p-3.5 rounded-xl bg-purple-50/60 border border-purple-100 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[11px] text-purple-600 font-medium block">
                      Assigned Role
                    </span>
                    <span className="text-xs font-bold text-purple-900 block leading-tight">
                      {selectedRole}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-xs font-bold text-slate-800 block mb-3">
                    Module Access ({selectedModules.length})
                  </span>
                  <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                    {ALL_SYSTEM_MODULES.map((m) => {
                      const hasAccess = selectedModules.includes(m.id);
                      return (
                        <div
                          key={m.id}
                          className={`flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg ${
                            hasAccess
                              ? 'bg-emerald-50/50 text-emerald-900'
                              : 'opacity-40 text-slate-400'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                hasAccess ? 'bg-emerald-500' : 'bg-slate-300'
                              }`}
                            ></span>
                            <span className="font-semibold">{m.name}</span>
                          </div>
                          {hasAccess && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Navigation */}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleSaveUpdate}
                disabled={isSaving}
                className="inline-flex items-center gap-2 bg-[#155EEF] hover:bg-blue-700 text-white px-7 py-2.5 rounded-xl text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer"
              >
                {isSaving ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Saving Changes...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Save &amp; Update User</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
