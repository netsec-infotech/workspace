'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Header, { showGlobalToast } from '@/components/Header';
import {
  ArrowLeft,
  User,
  Mail,
  Phone,
  Building,
  Briefcase,
  Calendar,
  Clock,
  MapPin,
  Lock,
  Shield,
  ShieldCheck,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Crown,
  Settings,
  Users,
  UserCheck,
  BarChart3,
  ChevronRight,
  Sparkles,
  Key,
  ShieldAlert,
  Activity,
  Laptop,
  CheckSquare,
  Search,
  Filter,
  FileText,
  UserPlus,
  RefreshCw,
  LogOut,
  Send,
} from 'lucide-react';

interface SystemUserData {
  id: number | string;
  name: string;
  username?: string;
  email: string;
  role: string;
  employee_id?: string;
  employeeId?: string;
  designation?: string;
  department?: string;
  avatar_img?: string | null;
  phone?: string;
  location?: string;
  status: 'Active' | 'Inactive';
  permissions?: string[] | Record<string, any>;
  created_at?: string;
  joiningDate?: string;
  reportingManager?: string;
  employmentType?: string;
  shift?: string;
  workEmail?: string;
  extension?: string;
  notes?: string;
  lastLogin?: string;
  dob?: string;
  gender?: string;
}

const ALL_SYSTEM_MODULES = [
  { id: 'dashboard', name: 'Dashboard', category: 'Core', desc: 'Main system KPI dashboard & overview' },
  { id: 'dashboard_analytics', name: 'Dashboard Analytics', category: 'Core', desc: 'Detailed business and security analytics' },
  { id: 'hrms', name: 'HRMS Overview', category: 'HRMS', desc: 'Workforce dashboard & stats' },
  { id: 'employees', name: 'Employees Directory', category: 'HRMS', desc: 'Staff directory & profiles' },
  { id: 'attendance', name: 'Attendance Management', category: 'HRMS', desc: 'Daily punch logs & timesheets' },
  { id: 'leave', name: 'Leave Tracker', category: 'HRMS', desc: 'Leave approvals & balances' },
  { id: 'payroll', name: 'Payroll', category: 'HRMS', desc: 'Salary slips & disbursements' },
  { id: 'performance', name: 'Performance', category: 'HRMS', desc: 'KPI appraisals & reviews' },
  { id: 'recruitment', name: 'Recruitment', category: 'HRMS', desc: 'Job openings & candidate pipeline' },
  { id: 'services', name: 'Services', category: 'Operations', desc: 'Security services & catalog' },
  { id: 'services_categories', name: 'Service Categories', category: 'Operations', desc: 'Categorization of services' },
  { id: 'service_visits', name: 'Service Visits', category: 'Operations', desc: 'Onsite inspections & engineer visits' },
  { id: 'service_reports', name: 'Service Reports', category: 'Operations', desc: 'Service execution audit reports' },
  { id: 'clients', name: 'Clients', category: 'Operations', desc: 'Enterprise accounts & CRM' },
  { id: 'client_groups', name: 'Client Groups', category: 'Operations', desc: 'Client segment groupings' },
  { id: 'projects', name: 'Projects', category: 'Operations', desc: 'Project tracker & deliverables' },
  { id: 'project_board', name: 'Project Board', category: 'Operations', desc: 'Kanban view of project sprints' },
  { id: 'project_milestones', name: 'Milestones', category: 'Operations', desc: 'Contract milestone delivery' },
  { id: 'invoices', name: 'Invoices', category: 'Finance', desc: 'Tax invoices & billing' },
  { id: 'expenses', name: 'Expenses', category: 'Finance', desc: 'Company overheads & reimbursement' },
  { id: 'payments', name: 'Payments', category: 'Finance', desc: 'Payment gateway & bank settlements' },
  { id: 'team_create', name: 'Create Team', category: 'Team & Collaboration', desc: 'Cross-functional team setup' },
  { id: 'tasks', name: 'Assign Task', category: 'Team & Collaboration', desc: 'Task delegation to staff' },
  { id: 'my_tasks', name: 'My Tasks', category: 'Team & Collaboration', desc: 'Personal task assignment board' },
  { id: 'team_view', name: 'Team View', category: 'Team & Collaboration', desc: 'Departmental group overview' },
  { id: 'team_chat', name: 'Team Chat', category: 'Team & Collaboration', desc: 'Internal messaging channels' },
  { id: 'users_roles', name: 'Users & Roles', category: 'Administration', desc: 'System user management & RBAC' },
  { id: 'calendar', name: 'Calendar', category: 'Collaboration', desc: 'Shared corporate scheduling' },
  { id: 'reports_analytics', name: 'Reports & Analytics', category: 'Administration', desc: 'Consolidated reporting suite' },
  { id: 'documents', name: 'Documents', category: 'Administration', desc: 'Company repository & files' },
  { id: 'policies', name: 'Policies', category: 'Administration', desc: 'Compliance handbook & SOPs' },
  { id: 'settings_company', name: 'Company Settings', category: 'Administration', desc: 'Brand, org profile & tax settings' },
  { id: 'settings_security', name: 'Security & Access', category: 'Administration', desc: 'Audit logs, password policy & 2FA' },
];

export default function FullUserDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const userId = (params?.id as string) || '1';

  const [user, setUser] = useState<SystemUserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'permissions' | 'employment' | 'security'>('overview');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [permissionSearch, setPermissionSearch] = useState('');
  const [permissionCategory, setPermissionCategory] = useState<string>('all');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showResetPassModal, setShowResetPassModal] = useState(false);
  const [newTempPassword, setNewTempPassword] = useState('Pass@' + Math.floor(1000 + Math.random() * 9000));
  const [isResettingPass, setIsResettingPass] = useState(false);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    showGlobalToast('Copied', `Copied ${label} to clipboard!`, 'success');
    setTimeout(() => setCopiedField(null), 2000);
  };

  const fetchUserData = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/auth/users/${userId}`);
      if (res.ok) {
        const data = await res.json();
        setUser(data);
        return;
      }

      // Fallback
      const allRes = await fetch('/api/auth/users');
      if (allRes.ok) {
        const list = await allRes.json();
        const found = list.find((u: any) => String(u.id) === String(userId) || u.employee_id === userId);
        if (found) {
          setUser(found);
          return;
        }
      }

      // Fallback to team members
      const teamRes = await fetch(`/api/team/${userId}`);
      if (teamRes.ok) {
        const teamData = await teamRes.json();
        setUser(teamData);
      }
    } catch (err) {
      console.error('Error fetching user details:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userId) {
      fetchUserData();
    }
  }, [userId]);

  const handleDeleteUser = async () => {
    if (!user) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/auth/users/${user.id}`, {
        method: 'DELETE',
      });
      await fetch(`/api/team/${user.id}`, {
        method: 'DELETE',
      }).catch(() => {});

      if (res.ok) {
        showGlobalToast('Deleted', `User "${user.name}" has been deleted.`, 'success');
        setTimeout(() => {
          router.push('/team');
        }, 800);
      } else {
        showGlobalToast('Error', 'Failed to delete user.', 'error');
      }
    } catch (err) {
      console.error('Error deleting user:', err);
      showGlobalToast('Error', 'Failed to delete user.', 'error');
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  const handleResetPassword = async () => {
    if (!user) return;
    setIsResettingPass(true);
    try {
      const res = await fetch(`/api/auth/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newTempPassword }),
      });
      if (res.ok) {
        showGlobalToast('Password Reset', `Temporary password set to: ${newTempPassword}`, 'success');
        setShowResetPassModal(false);
      } else {
        showGlobalToast('Error', 'Failed to update password.', 'error');
      }
    } catch (e) {
      showGlobalToast('Error', 'Server connection failure.', 'error');
    } finally {
      setIsResettingPass(false);
    }
  };

  const getRoleIcon = (roleName: string = '') => {
    const r = roleName.toLowerCase();
    if (r.includes('super admin')) return { icon: Crown, bg: 'bg-amber-500 text-white shadow-amber-500/20' };
    if (r.includes('admin')) return { icon: Settings, bg: 'bg-purple-600 text-white shadow-purple-500/20' };
    if (r.includes('hr')) return { icon: Users, bg: 'bg-violet-600 text-white shadow-violet-500/20' };
    if (r.includes('lead') || r.includes('manager')) return { icon: UserCheck, bg: 'bg-teal-600 text-white shadow-teal-500/20' };
    if (r.includes('finance')) return { icon: BarChart3, bg: 'bg-amber-600 text-white shadow-amber-500/20' };
    return { icon: Shield, bg: 'bg-blue-600 text-white shadow-blue-500/20' };
  };

  const permittedList: string[] = useMemo(() => {
    if (!user) return [];
    if (user.role?.toLowerCase() === 'super admin') {
      return ALL_SYSTEM_MODULES.map((m) => m.id);
    }
    if (Array.isArray(user.permissions)) {
      return user.permissions;
    }
    if (user.permissions && typeof user.permissions === 'object') {
      return Object.keys(user.permissions).filter((k) => (user.permissions as any)[k]?.view);
    }
    return ['dashboard', 'attendance', 'leave', 'documents', 'tasks', 'my_tasks', 'calendar'];
  }, [user]);

  const filteredModules = useMemo(() => {
    return ALL_SYSTEM_MODULES.filter((m) => {
      const matchSearch =
        m.name.toLowerCase().includes(permissionSearch.toLowerCase()) ||
        m.desc.toLowerCase().includes(permissionSearch.toLowerCase()) ||
        m.category.toLowerCase().includes(permissionSearch.toLowerCase());
      const matchCat = permissionCategory === 'all' || m.category.toLowerCase() === permissionCategory.toLowerCase();
      return matchSearch && matchCat;
    });
  }, [permissionSearch, permissionCategory]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC]">
        <Header />
        <div className="flex flex-col items-center justify-center h-[70vh] gap-3">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm font-semibold text-slate-600">Loading user profile...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F8FAFC]">
        <Header />
        <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-500 mx-auto flex items-center justify-center">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-800">User Not Found</h2>
          <p className="text-sm text-slate-500">The requested user account does not exist or has been removed.</p>
          <Link
            href="/team"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Users &amp; Roles</span>
          </Link>
        </div>
      </div>
    );
  }

  const RoleIconComp = getRoleIcon(user.role).icon;
  const roleBg = getRoleIcon(user.role).bg;
  const empId = user.employee_id || user.employeeId || `EMP-${String(user.id).padStart(4, '0')}`;
  const username = user.username || (user.email ? user.email.split('@')[0] : 'user');

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <Header />

      <main className="p-4 sm:p-6 lg:p-8 space-y-6 w-full max-w-[1720px] mx-auto font-sans">
        {/* Top Breadcrumbs & Back Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Link href="/" className="hover:text-blue-600 transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <Link href="/team" className="hover:text-blue-600 transition-colors">
              User &amp; Role
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-800 font-semibold">{user.name}</span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/team"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold transition-all shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Users &amp; Roles</span>
            </Link>
          </div>
        </div>

        {/* HERO PROFILE BANNER */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs relative overflow-hidden">
          {/* Subtle Top Gradient Accent */}
          <div className="h-28 bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-600 relative">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.2),transparent)]"></div>
          </div>

          <div className="px-6 pb-6 pt-0 relative">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 -mt-12 sm:-mt-14">
              {/* Avatar + Main Title */}
              <div className="flex flex-col sm:flex-row sm:items-end gap-5">
                <div className="relative inline-block shrink-0">
                  {user.avatar_img ? (
                    <img
                      src={user.avatar_img}
                      alt={user.name}
                      className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl object-cover ring-4 ring-white shadow-md bg-white"
                    />
                  ) : (
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-extrabold text-3xl flex items-center justify-center ring-4 ring-white shadow-md">
                      {user.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span
                    className={`absolute bottom-1 right-1 w-6 h-6 rounded-full border-2 border-white flex items-center justify-center shadow-xs ${
                      user.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                    title={user.status}
                  >
                    <span className="w-2 h-2 rounded-full bg-white"></span>
                  </span>
                </div>

                <div className="space-y-1.5 pt-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                      {user.name}
                    </h1>
                    <span className="px-3 py-1 rounded-full text-xs font-bold font-mono bg-slate-100 text-slate-700 border border-slate-200">
                      {empId}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                        user.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          user.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                      ></span>
                      {user.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">@{username}</span>
                    <span>•</span>
                    <span className="font-medium text-slate-600">{user.designation || user.role}</span>
                    <span>•</span>
                    <span className="font-medium text-slate-600">{user.department || 'Development'}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {user.location || 'Head Office'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons Right */}
              <div className="flex items-center gap-2.5 self-start lg:self-end shrink-0 pt-2">
                <Link
                  href={`/team/users/${user.id}/edit`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit User</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setShowResetPassModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-colors cursor-pointer shadow-2xs"
                  title="Reset user password"
                >
                  <Key className="w-3.5 h-3.5 text-amber-600" />
                  <span>Reset Password</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 font-semibold text-xs transition-colors cursor-pointer"
                  title="Delete user"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>

            {/* Quick Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-6 mt-6 border-t border-slate-100">
              <div className="p-3 bg-slate-50/80 rounded-2xl border border-slate-100">
                <span className="text-[11px] font-medium text-slate-400 block">Assigned Role</span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <RoleIconComp className="w-4 h-4 text-blue-600" />
                  <span className="text-xs font-bold text-slate-900">{user.role}</span>
                </div>
              </div>

              <div className="p-3 bg-slate-50/80 rounded-2xl border border-slate-100">
                <span className="text-[11px] font-medium text-slate-400 block">Page Access</span>
                <span className="text-xs font-bold text-slate-900 mt-0.5 block">
                  {permittedList.length} of {ALL_SYSTEM_MODULES.length} Pages
                </span>
              </div>

              <div className="p-3 bg-slate-50/80 rounded-2xl border border-slate-100">
                <span className="text-[11px] font-medium text-slate-400 block">Reporting Manager</span>
                <span className="text-xs font-bold text-slate-900 mt-0.5 block truncate">
                  {user.reportingManager || 'Himanshu Chavda'}
                </span>
              </div>

              <div className="p-3 bg-slate-50/80 rounded-2xl border border-slate-100">
                <span className="text-[11px] font-medium text-slate-400 block">Last Active</span>
                <span className="text-xs font-bold text-slate-900 mt-0.5 block">
                  {user.lastLogin || 'Active recently'}
                </span>
              </div>
            </div>

            {/* Full Page Navigation Tabs */}
            <div className="flex items-center gap-2 pt-6 mt-6 border-t border-slate-100 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 ${
                  activeTab === 'overview'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Overview &amp; Profile</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('permissions')}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 ${
                  activeTab === 'permissions'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Role &amp; Permissions Matrix ({permittedList.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('employment')}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 ${
                  activeTab === 'employment'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Employment &amp; Organization</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('security')}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 ${
                  activeTab === 'security'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Security &amp; Login Sessions</span>
              </button>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* TAB 1: OVERVIEW & PROFILE */}
        {/* ========================================================= */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-200">
            {/* Left Column (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              {/* Personal Details */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                      <User className="w-4 h-4 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Personal &amp; Contact Details</h3>
                      <p className="text-xs text-slate-400">Identity details and primary communication channels</p>
                    </div>
                  </div>
                  <Link
                    href={`/team/users/${user.id}/edit`}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Edit
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Full Name</span>
                    <span className="text-xs font-bold text-slate-900">{user.name}</span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Username</span>
                      <span className="text-xs font-bold text-slate-900 font-mono">@{username}</span>
                    </div>
                    <button
                      onClick={() => copyToClipboard(username, 'Username')}
                      className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors"
                      title="Copy username"
                    >
                      {copiedField === 'Username' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100 flex items-center justify-between">
                    <div className="min-w-0 pr-2">
                      <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Email Address</span>
                      <span className="text-xs font-semibold text-slate-800 truncate block">{user.email}</span>
                    </div>
                    <button
                      onClick={() => copyToClipboard(user.email, 'Email')}
                      className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors shrink-0"
                      title="Copy email"
                    >
                      {copiedField === 'Email' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Phone Number</span>
                      <span className="text-xs font-semibold text-slate-800">{user.phone || '+91 98765 43210'}</span>
                    </div>
                    <button
                      onClick={() => copyToClipboard(user.phone || '+91 98765 43210', 'Phone')}
                      className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors"
                      title="Copy phone"
                    >
                      {copiedField === 'Phone' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Gender</span>
                    <span className="text-xs font-semibold text-slate-800">{user.gender || 'Male'}</span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Date of Birth</span>
                    <span className="text-xs font-semibold text-slate-800">{user.dob || '15 Jan 1995'}</span>
                  </div>
                </div>
              </div>

              {/* Security & Credentials Overview */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Lock className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Security &amp; Login Snapshot</h3>
                    <p className="text-xs text-slate-400">Account status, credentials, and verification</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-1">Account Access</span>
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                      Active &amp; Granted
                    </span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-1">Password Credentials</span>
                    <span className="text-xs font-mono font-semibold text-slate-800 block">••••••••••••</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Encrypted in DB</span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-1">2FA Protection</span>
                    <span className="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg inline-block">
                      Email Verification
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column (5 cols) */}
            <div className="lg:col-span-5 space-y-6">
              {/* Role Card */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                      <ShieldCheck className="w-4 h-4 text-purple-600" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Current Role</h3>
                      <p className="text-xs text-slate-400">Assigned RBAC profile</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab('permissions')}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    View All
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-50/80 to-blue-50/60 border border-purple-200/60 flex items-center gap-3.5">
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${roleBg}`}>
                    <RoleIconComp className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 block">
                      Role Profile
                    </span>
                    <span className="text-sm font-bold text-slate-900">{user.role}</span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Grants access to {permittedList.length} pages across the system.
                    </p>
                  </div>
                </div>

                {/* Quick Allowed Pages list */}
                <div>
                  <span className="text-xs font-bold text-slate-800 block mb-2">
                    Key Page Permissions ({permittedList.length})
                  </span>
                  <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
                    {ALL_SYSTEM_MODULES.slice(0, 8).map((m) => {
                      const hasAccess = permittedList.includes(m.id);
                      return (
                        <div
                          key={m.id}
                          className={`flex items-center justify-between py-2 px-3 rounded-xl text-xs ${
                            hasAccess
                              ? 'bg-slate-50 text-slate-800 font-medium'
                              : 'opacity-40 text-slate-400'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                hasAccess ? 'bg-emerald-500' : 'bg-slate-300'
                              }`}
                            ></span>
                            <span>{m.name}</span>
                          </div>
                          {hasAccess ? (
                            <span className="text-[11px] font-semibold text-emerald-600">Allowed</span>
                          ) : (
                            <span className="text-[10px] text-slate-400">Restricted</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Organization Quick Summary */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-3">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Organization Summary
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
                    <span className="text-slate-400">Department</span>
                    <span className="font-semibold text-slate-800">{user.department || 'Development'}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
                    <span className="text-slate-400">Designation</span>
                    <span className="font-semibold text-slate-800">{user.designation || user.role}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
                    <span className="text-slate-400">Work Shift</span>
                    <span className="font-semibold text-slate-800">{user.shift || 'General (09:00 - 06:00)'}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-slate-400">Joined NetSec</span>
                    <span className="font-semibold text-slate-800">{user.joiningDate || '15 Jan 2024'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: ROLE & PERMISSIONS MATRIX */}
        {/* ========================================================= */}
        {activeTab === 'permissions' && (
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6 animate-in fade-in duration-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200/60">
                    Role: {user.role}
                  </span>
                  <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                    {permittedList.length} of {ALL_SYSTEM_MODULES.length} Permitted
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
                  System Page Permissions Matrix
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Complete list of application routes and access authorizations assigned to this account.
                </p>
              </div>

              <Link
                href={`/team/users/${user.id}/edit`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs self-start md:self-auto"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Modify Permissions</span>
              </Link>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search page or capability..."
                  value={permissionSearch}
                  onChange={(e) => setPermissionSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
                {['all', 'Core', 'HRMS', 'Operations', 'Finance', 'Administration'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setPermissionCategory(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all capitalize whitespace-nowrap cursor-pointer ${
                      permissionCategory.toLowerCase() === cat.toLowerCase()
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/70'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Permissions Matrix Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-2">
              {filteredModules.map((m) => {
                const hasAccess = permittedList.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className={`p-4 rounded-2xl border transition-all ${
                      hasAccess
                        ? 'bg-white border-slate-200/90 shadow-2xs hover:border-slate-300'
                        : 'bg-slate-50/50 border-slate-200/50 opacity-60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                          {m.category}
                        </span>
                        <h4 className="text-xs font-bold text-slate-900 leading-tight">
                          {m.name}
                        </h4>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          hasAccess
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {hasAccess ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Granted</span>
                          </>
                        ) : (
                          <span>Denied</span>
                        )}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 line-clamp-2 mb-3">
                      {m.desc}
                    </p>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100 text-[10px] text-slate-400">
                      <span className={hasAccess ? 'text-slate-700 font-semibold' : ''}>View</span>
                      <span>•</span>
                      <span className={hasAccess ? 'text-slate-700 font-semibold' : ''}>Create</span>
                      <span>•</span>
                      <span className={hasAccess ? 'text-slate-700 font-semibold' : ''}>Edit</span>
                      <span>•</span>
                      <span className={hasAccess ? 'text-slate-700 font-semibold' : ''}>Export</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: EMPLOYMENT & ORGANIZATION */}
        {/* ========================================================= */}
        {activeTab === 'employment' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-200">
            {/* Left 8 Cols */}
            <div className="lg:col-span-8 space-y-6">
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                      <Briefcase className="w-4 h-4 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Employment Information</h3>
                      <p className="text-xs text-slate-400">Contract, position, and work parameters</p>
                    </div>
                  </div>
                  <Link
                    href={`/team/users/${user.id}/edit`}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Edit
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Employee ID</span>
                    <span className="text-xs font-bold text-slate-900 font-mono">{empId}</span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Department</span>
                    <span className="text-xs font-semibold text-slate-800">{user.department || 'Development'}</span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Designation</span>
                    <span className="text-xs font-semibold text-slate-800">{user.designation || user.role}</span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Reporting Manager</span>
                    <span className="text-xs font-semibold text-slate-800">{user.reportingManager || 'Himanshu Chavda'}</span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Joining Date</span>
                    <span className="text-xs font-semibold text-slate-800">{user.joiningDate || '15 Jan 2024'}</span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Employment Type</span>
                    <span className="text-xs font-semibold text-slate-800">{user.employmentType || 'Full Time'}</span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Work Location</span>
                    <span className="text-xs font-semibold text-slate-800">{user.location || 'Head Office (Vadodara)'}</span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Work Shift</span>
                    <span className="text-xs font-semibold text-slate-800">{user.shift || 'General (09:00 - 06:00)'}</span>
                  </div>

                  <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100">
                    <span className="text-[11px] font-medium text-slate-400 block mb-0.5">Status</span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold ${
                        user.status === 'Active' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          user.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                      ></span>
                      {user.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
                  <div className="text-xs">
                    <span className="text-slate-400 block text-[11px]">Work Email</span>
                    <span className="font-semibold text-slate-800">{user.workEmail || user.email}</span>
                  </div>
                  <div className="text-xs">
                    <span className="text-slate-400 block text-[11px]">Extension</span>
                    <span className="font-semibold text-slate-800">{user.extension || 'Ext. 104'}</span>
                  </div>
                </div>
              </div>

              {/* Bio & Additional Notes */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-3">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Internal Notes &amp; Biography
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {user.notes ||
                    'Employee operates in key engineering projects, adhering to NetSec Infotech information security protocols and standard operations guidelines.'}
                </p>
              </div>
            </div>

            {/* Right 4 Cols: Organization Hierarchy */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Reporting Hierarchy
                </h4>

                <div className="space-y-4 relative before:absolute before:left-4 before:top-4 before:bottom-4 before:w-0.5 before:bg-slate-200">
                  {/* Reporting Manager */}
                  <div className="flex items-center gap-3 relative z-10">
                    <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center ring-4 ring-white shadow-xs">
                      HC
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Manager</span>
                      <span className="text-xs font-bold text-slate-900">Himanshu Chavda</span>
                      <span className="text-[11px] text-slate-500 block">Lead Solution Architect</span>
                    </div>
                  </div>

                  {/* Current User */}
                  <div className="flex items-center gap-3 relative z-10 pl-4">
                    <div className="w-8 h-8 rounded-full bg-emerald-500 text-white font-bold text-xs flex items-center justify-center ring-4 ring-white shadow-xs">
                      {user.name.charAt(0)}
                    </div>
                    <div>
                      <span className="text-[10px] text-emerald-600 font-bold block">Current User</span>
                      <span className="text-xs font-bold text-slate-900">{user.name}</span>
                      <span className="text-[11px] text-slate-500 block">{user.designation || user.role}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 4: SECURITY & LOGIN SESSIONS */}
        {/* ========================================================= */}
        {activeTab === 'security' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-200">
            {/* Left 7 cols */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                      <Key className="w-4 h-4 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Authentication &amp; Credentials</h3>
                      <p className="text-xs text-slate-400">Password management and security policies</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowResetPassModal(true)}
                    className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Reset Password
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">Password Status</span>
                      <span className="text-[11px] text-slate-500">
                        Password is securely stored in database. Reset anytime as administrator.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowResetPassModal(true)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs"
                    >
                      Change
                    </button>
                  </div>

                  <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">Two-Factor Authentication</span>
                      <span className="text-[11px] text-slate-500">
                        Require email confirmation code when logging in from new devices.
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                      Enabled
                    </span>
                  </div>
                </div>
              </div>

              {/* Recent Security Activity Log */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Recent Security Events
                </h4>

                <div className="space-y-3">
                  <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50/60 border border-slate-100">
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">Successful Web Login</span>
                      <span className="text-[11px] text-slate-400 block">IP: 192.168.1.104 • Chrome on Windows</span>
                      <span className="text-[10px] text-slate-400 mt-1 block">Today at 10:45 AM</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50/60 border border-slate-100">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">Role Verified &amp; Permissions Cached</span>
                      <span className="text-[11px] text-slate-400 block">Role: {user.role}</span>
                      <span className="text-[10px] text-slate-400 mt-1 block">Yesterday at 04:30 PM</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right 5 cols: Active Device Session */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Active Web Session
                </h4>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Laptop className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">Windows PC • Chrome</span>
                      <span className="text-[11px] text-emerald-600 font-semibold block">Active Now (This Device)</span>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-200/60 space-y-1">
                    <div className="flex justify-between">
                      <span>IP Address:</span>
                      <span className="font-mono text-slate-800 font-semibold">127.0.0.1</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Location:</span>
                      <span className="text-slate-800 font-semibold">{user.location || 'Vadodara, India'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Delete User Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-slate-900">Delete User Account</h3>
              <p className="text-xs text-slate-500">
                Are you sure you want to permanently delete user <strong>&quot;{user.name}&quot;</strong> ({empId})?
                This action will delete user access and cannot be undone.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                disabled={isDeleting}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-2"
              >
                {isDeleting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Yes, Delete User</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {showResetPassModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <Key className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-slate-900">Reset User Password</h3>
              <p className="text-xs text-slate-500">
                Generate or enter a new temporary password for <strong>{user.name}</strong>.
              </p>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={newTempPassword}
                    onChange={(e) => setNewTempPassword(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setNewTempPassword('Pass@' + Math.floor(1000 + Math.random() * 9000))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-blue-600 text-[11px] font-semibold"
                  >
                    Generate
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowResetPassModal(false)}
                disabled={isResettingPass}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetPassword}
                disabled={isResettingPass}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-2"
              >
                {isResettingPass ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Updating...</span>
                  </>
                ) : (
                  <span>Update Password</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
