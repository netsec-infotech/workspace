'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Sun,
  Moon,
  ChevronDown,
  ChevronRight,
  Calendar,
  User,
  Settings,
  Activity,
  LogOut,
  ShieldCheck,
  CheckCircle2,
  X,
  AlertTriangle,
  Info,
  XCircle,
  Mail,
  Phone,
  Building,
  MapPin,
  Clock,
  Sparkles,
  ExternalLink,
  Edit3,
  Key,
  Menu,
} from 'lucide-react';
import Link from 'next/link';

interface ToastItem {
  id: string;
  title: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

export function showGlobalToast(
  title: string,
  message: string,
  type: 'success' | 'info' | 'warning' | 'error' = 'success'
) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('netsec-toast', {
        detail: { title, message, type },
      })
    );
  }
}

interface HeaderProps {
  title?: string;
  subtitle?: string;
  dateStr?: string;
  breadcrumb?: string;
  showSubheader?: boolean;
}

export default function Header({
  title = 'Hello, Admin! 👋',
  subtitle,
  dateStr,
  breadcrumb,
}: HeaderProps) {
  const router = useRouter();
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [liveDate, setLiveDate] = useState<string>('');

  useEffect(() => {
    const updateDate = () => {
      setLiveDate(
        new Date().toLocaleDateString('en-US', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      );
    };
    updateDate();
    const t = setInterval(updateDate, 60000);
    return () => clearInterval(t);
  }, []);

  // Sync theme state from localStorage and DOM on mount & across tabs/components
  useEffect(() => {
    const syncTheme = () => {
      try {
        const storedTheme = localStorage.getItem('netsec_theme');
        const dark = storedTheme === 'dark';
        setIsDarkMode(dark);
        document.documentElement.classList.toggle('dark', dark);
      } catch (e) {
        console.error('Theme sync error:', e);
      }
    };
    syncTheme();
    window.addEventListener('netsec-theme-change', syncTheme);
    window.addEventListener('storage', syncTheme);
    return () => {
      window.removeEventListener('netsec-theme-change', syncTheme);
      window.removeEventListener('storage', syncTheme);
    };
  }, []);

  const handleToggleTheme = () => {
    const nextDark = !isDarkMode;
    setIsDarkMode(nextDark);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('netsec_theme', nextDark ? 'dark' : 'light');
        document.documentElement.classList.toggle('dark', nextDark);
        window.dispatchEvent(new Event('netsec-theme-change'));
      }
    } catch (e) {
      console.error('Theme toggle error:', e);
    }
    showGlobalToast('Theme Toggle', nextDark ? 'Switched to Dark mode' : 'Switched to Light mode', 'info');
  };

  // Close profile dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    if (showProfileMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showProfileMenu]);

  const handleSignOut = () => {
    setShowProfileMenu(false);
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('netsec_user');
        localStorage.removeItem('token');
        sessionStorage.clear();
      }
    } catch (e) {
      console.error('Logout error:', e);
    }
    showGlobalToast('Signed Out', 'You have been safely signed out. Redirecting...', 'info');
    router.push('/login');
  };

  // Modals controlled from Admin dropdown
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Sync user from localStorage & Backend PostgreSQL API
  useEffect(() => {
    let isFetchingMe = false;
    let lastMeFetchAt = 0;

    const loadUser = async () => {
      try {
        const stored = localStorage.getItem('netsec_user');
        const token = localStorage.getItem('token');
        let localUser: any = null;
        if (stored) {
          try {
            localUser = JSON.parse(stored);
            setCurrentUser(localUser);
            setProfileData((prev) => ({
              ...prev,
              name: localUser.name || prev.name,
              title: localUser.designation || localUser.role || prev.title,
              department: localUser.department || prev.department,
              email: localUser.email || prev.email,
              phone: localUser.phone || prev.phone,
              employeeId: localUser.employee_id || prev.employeeId,
              location: localUser.location || prev.location,
            }));
          } catch (e) {
            console.error('Error parsing stored user:', e);
          }
        }

        // Only query /api/auth/me when an auth token is actually present
        if (!token) {
          return;
        }

        // Prevent duplicate / rapid refetch storms
        const now = Date.now();
        if (isFetchingMe || now - lastMeFetchAt < 2000) {
          return;
        }
        isFetchingMe = true;
        lastMeFetchAt = now;

        // Live backend PostgreSQL sync via GET /api/auth/me
        fetch('/api/auth/me')
          .then((res) => (res.ok ? res.json() : null))
          .then((backendUser) => {
            if (backendUser && backendUser.id) {
              const merged = { ...localUser, ...backendUser };
              setCurrentUser(merged);
              localStorage.setItem('netsec_user', JSON.stringify(merged));
              setProfileData((prev) => ({
                ...prev,
                name: merged.name || prev.name,
                title: merged.designation || merged.role || prev.title,
                department: merged.department || prev.department,
                email: merged.email || prev.email,
                phone: merged.phone || prev.phone,
                employeeId: merged.employee_id || prev.employeeId,
                location: merged.location || prev.location,
              }));
            }
          })
          .catch(() => {
            // Silently retain localStorage state if backend is offline
          })
          .finally(() => {
            isFetchingMe = false;
          });
      } catch (e) {
        console.error('Error loading stored user:', e);
      }
    };
    loadUser();
    window.addEventListener('netsec-auth-change', loadUser);
    return () => window.removeEventListener('netsec-auth-change', loadUser);
  }, []);

  // Profile Edit State within Modal
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileData, setProfileData] = useState({
    name: 'Himanshu Chavda',
    title: 'Super Administrator & Tech Lead',
    department: 'Executive / Engineering',
    email: 'admin@netsecinfotech.com',
    phone: '+91 98765 43210',
    location: 'Vadodara, Gujarat, India',
    employeeId: 'NSEC-ADM-001',
    joinedDate: '15 Jan 2022',
  });

  // Global Toast Notifications State
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const handleToastEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{
        title?: string;
        message?: string;
        type?: 'success' | 'info' | 'warning' | 'error';
      }>;
      const detail = customEvent.detail || {};
      const newToast: ToastItem = {
        id: Math.random().toString(36).substring(2, 9),
        title: detail.title || 'Success',
        message: detail.message || 'Operation completed successfully!',
        type: detail.type || 'success',
      };

      setToasts((prev) => [...prev, newToast]);

      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
      }, 3800);
    };

    window.addEventListener('netsec-toast', handleToastEvent);
    return () => {
      window.removeEventListener('netsec-toast', handleToastEvent);
    };
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setIsEditingProfile(false);
    showGlobalToast('Profile Updated', 'Admin profile changes saved successfully!', 'success');
  };

  return (
    <>
      {/* GLOBAL TOP-RIGHT TOAST POPUP NOTIFICATION (Glass Effect) */}
      <div className="fixed top-5 right-5 z-[9999] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
        {toasts.map((toast) => {
          const isSuccess = toast.type === 'success';
          const isError = toast.type === 'error';
          const isWarning = toast.type === 'warning';

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-3 p-4 rounded-2xl shadow-xl transition-all duration-300 animate-in slide-in-from-top-3 fade-in border backdrop-blur-xl ${isSuccess
                ? 'bg-white/95 border-emerald-200/90 text-slate-800 ring-1 ring-emerald-500/10'
                : isError
                  ? 'bg-white/95 border-rose-200/90 text-slate-800 ring-1 ring-rose-500/10'
                  : isWarning
                    ? 'bg-white/95 border-amber-200/90 text-slate-800 ring-1 ring-amber-500/10'
                    : 'bg-white/95 border-blue-200/90 text-slate-800 ring-1 ring-blue-500/10'
                }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isSuccess
                  ? 'bg-emerald-50 text-emerald-600'
                  : isError
                    ? 'bg-rose-50 text-rose-600'
                    : isWarning
                      ? 'bg-amber-50 text-amber-600'
                      : 'bg-blue-50 text-blue-600'
                  }`}
              >
                {isSuccess && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
                {isError && <XCircle className="w-5 h-5 text-rose-600" />}
                {isWarning && <AlertTriangle className="w-5 h-5 text-amber-600" />}
                {!isSuccess && !isError && !isWarning && <Info className="w-5 h-5 text-blue-600" />}
              </div>

              <div className="flex-1 min-w-0 pr-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 leading-snug">{toast.title}</h4>
                  <span className="text-[10px] text-slate-400 font-mono">Just now</span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{toast.message}</p>
              </div>

              <button
                onClick={() => removeToast(toast.id)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100/70 transition-colors"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-md sticky top-0 z-30 shadow-2xs">
        {/* Top Header Row - exactly matches Sidebar header height (76px) */}
        <div className="h-[76px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Greeting Title & Subtitle or Breadcrumbs */}
          <div className="min-w-0 flex-1 flex items-center gap-3">
            {/* Mobile Brand Logo */}
            <Link href="/" className="md:hidden flex items-center gap-2 shrink-0">
              <img src="/logo-icon.png" alt="NetSec InfoTech" className="h-8 w-8 object-contain" />
              <span className="text-xs font-black text-slate-900 hidden xs:inline sm:hidden tracking-tight">NetSec</span>
            </Link>

            {/* Frozen Greeting Message across all pages */}
            <div className="min-w-0">
              <h1 className="flex items-center gap-2">
                <span
                  style={{ minWidth: '94.844px', height: '24px', lineHeight: '24px' }}
                  className="text-base sm:text-lg lg:text-xl font-bold text-slate-900 tracking-tight inline-flex items-center whitespace-nowrap"
                >
                  Hello,{' '}
                  {currentUser?.username ||
                    (currentUser?.name ? currentUser.name.split(' ')[0] : null) ||
                    (currentUser?.email ? currentUser.email.split('@')[0] : null) ||
                    'Admin'}
                  ! 👋
                </span>
              </h1>
            </div>
          </div>

          {/* Right Action Icons & Profile */}
          <div className="flex items-center gap-4 shrink-0">
            {/* Date pill display */}
            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200/60 rounded-xl text-xs font-semibold text-slate-700">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <span>{dateStr && dateStr !== 'Mon, 16 May 2024' ? dateStr : (liveDate || 'Today')}</span>
            </div>

            {/* Theme Toggle */}
            <button
              onClick={handleToggleTheme}
              className="p-2.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              title={isDarkMode ? 'Switch to Light mode' : 'Switch to Dark mode'}
              aria-label={isDarkMode ? 'Switch to Light mode' : 'Switch to Dark mode'}
            >
              {isDarkMode ? <Moon className="w-4.5 h-4.5 text-blue-400" /> : <Sun className="w-4.5 h-4.5 text-amber-500" />}
            </button>

            {/* Notifications with Red Badge */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 transition-colors cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                <span className="absolute -top-0.5 -right-0.5 bg-rose-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center border-2 border-white shadow-2xs">
                  5
                </span>
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-3 w-80 bg-white rounded-2xl shadow-xl border border-slate-100 p-4 z-50 animate-in fade-in slide-in-from-top-2">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h4 className="font-semibold text-slate-900 text-sm">Notifications</h4>
                    <span
                      onClick={() => {
                        setShowNotifications(false);
                        showGlobalToast('Notifications', 'All notifications marked as read', 'info');
                      }}
                      className="text-xs text-blue-600 font-medium cursor-pointer hover:underline"
                    >
                      Mark all as read
                    </span>
                  </div>
                  <div className="mt-2 space-y-2 max-h-60 overflow-y-auto">
                    <div className="p-2.5 rounded-xl bg-blue-50/60 border border-blue-100 text-xs">
                      <p className="font-semibold text-slate-800">Brute Force Alert Blocked</p>
                      <p className="text-slate-500">Target Server 192.168.1.45 protected</p>
                      <span className="text-[10px] text-slate-400">10m ago</span>
                    </div>
                    <div className="p-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-100 text-xs transition-colors">
                      <p className="font-semibold text-slate-800">Ticket #TCK-1023 Resolved</p>
                      <p className="text-slate-500">Priya Patel closed the ticket</p>
                      <span className="text-[10px] text-slate-400">15m ago</span>
                    </div>
                    <div className="p-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-100 text-xs transition-colors">
                      <p className="font-semibold text-slate-800">New Client Onboarded</p>
                      <p className="text-slate-500">Quantum FinTech Labs active</p>
                      <span className="text-[10px] text-slate-400">1h ago</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* CREATIVE USER PILL & DROPDOWN MENU */}
            <div className="relative" ref={profileMenuRef}>
              <button
                onClick={() => setShowProfileMenu(!showProfileMenu)}
                className={`flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full border transition-all cursor-pointer ${
                  showProfileMenu
                    ? 'bg-purple-50/70 border-purple-300 ring-2 ring-purple-300/30 shadow-xs'
                    : 'bg-white border-purple-200/90 hover:border-purple-300 hover:bg-purple-50/30 shadow-2xs'
                }`}
                title="Account Menu"
              >
                {/* Circular Avatar */}
                <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 ring-1 ring-purple-100">
                  <img
                    src={currentUser?.avatar_img || ""}
                    alt={currentUser?.name || "User Photo"}
                    className="w-full h-full object-cover"
                  />
                </div>

                {/* User Name */}
                <span className="text-sm font-bold text-slate-800 tracking-tight hidden sm:inline-block">
                  {currentUser?.name || 'NetSec Admin'}
                </span>

                {/* Role Badge: pill badge with light purple bg, uppercase */}
                <span className="px-2.5 py-0.5 bg-purple-100 text-[#6927da] font-extrabold text-[10px] rounded-full uppercase tracking-wider">
                  {currentUser?.role ? currentUser.role.toUpperCase() : 'SUPER ADMIN'}
                </span>

                {/* Down Chevron */}
                <ChevronDown
                  className={`w-4 h-4 text-slate-700 stroke-[2.5] transition-transform duration-200 ${
                    showProfileMenu ? 'rotate-180 text-[#6927da]' : ''
                  }`}
                />
              </button>

              {/* Exact Styled Dropdown Menu Matching Uploaded Image */}
              {showProfileMenu && (
                <div className="absolute right-0 top-full mt-2 w-[340px] bg-white rounded-3xl shadow-2xl border border-purple-100/90 p-4 space-y-3 z-50 animate-in fade-in slide-in-from-top-1">
                  {/* Lavender / Purple Gradient Profile Header Box */}
                  <div className="bg-gradient-to-r from-purple-50/80 via-purple-100/60 to-indigo-50/50 rounded-2xl p-4 flex items-center gap-3.5 relative overflow-hidden">
                    {/* Soft decorative glow */}
                    <div className="absolute -top-12 -right-12 w-28 h-28 bg-purple-300/30 rounded-full blur-xl pointer-events-none" />

                    {/* Avatar with Green Online Status Dot */}
                    <div className="relative w-14 h-14 shrink-0">
                      <div className="w-14 h-14 rounded-full overflow-hidden ring-2 ring-white shadow-xs">
                        <img
                          src={currentUser?.avatar_img || ""}
                          alt={currentUser?.name || "User"}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 bg-emerald-500 rounded-full border-2 border-white shadow-2xs" />
                    </div>

                    {/* User Details */}
                    <div className="min-w-0 flex-1 z-10">
                      <h4 className="text-base font-bold text-slate-900 leading-tight truncate">
                        {currentUser?.name || 'NetSec Admin'}
                      </h4>
                      <p className="text-xs text-slate-500 font-normal truncate mt-0.5">
                        {currentUser?.email || 'admin@netsecinfotech.com'}
                      </p>
                      <span className="inline-block mt-2 px-3 py-0.5 bg-purple-100 text-[#6927da] text-xs font-semibold rounded-full">
                        {currentUser?.role || 'Super Admin'}
                      </span>
                    </div>
                  </div>

                  {/* Menu Items matching image */}
                  <div className="space-y-1 pt-1">
                    {/* 1. My Profile */}
                    <Link
                      href="/profile"
                      onClick={() => setShowProfileMenu(false)}
                      className="w-full flex items-center justify-between p-3 rounded-2xl bg-purple-50 text-[#6927da] hover:bg-purple-100/80 transition-colors font-medium text-sm group cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <User className="w-5 h-5 text-[#6927da] stroke-[2]" />
                        <span className="font-semibold text-sm">My Profile</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#6927da] stroke-[2] group-hover:translate-x-0.5 transition-transform" />
                    </Link>

                    {/* 2. Settings (Super Admin → /settings, Regular Users → /employee/settings) */}
                    <Link
                      href={
                        ['super admin', 'super administrator'].includes(String(currentUser?.role || '').trim().toLowerCase()) ||
                        (Array.isArray(currentUser?.permissions) && currentUser.permissions.some((p: string) => String(p).toLowerCase() === 'all'))
                          ? '/settings'
                          : '/employee/settings'
                      }
                      onClick={() => setShowProfileMenu(false)}
                      className="w-full flex items-center justify-between p-3 rounded-2xl text-slate-800 hover:bg-slate-50 transition-colors font-medium text-sm group cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <Settings className="w-5 h-5 text-slate-800 stroke-[2]" />
                        <span className="font-medium text-sm text-slate-800">Settings</span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 stroke-[2] group-hover:translate-x-0.5 transition-transform" />
                    </Link>

                    {/* Divider */}
                    <div className="border-t border-slate-100 my-1"></div>

                    {/* 3. Sign Out */}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-3 p-3 rounded-2xl text-rose-500 hover:bg-rose-50/80 transition-colors font-semibold text-sm cursor-pointer"
                    >
                      <LogOut className="w-5 h-5 text-rose-500 stroke-[2]" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 1. CREATIVE ADMIN VIEW PROFILE MODAL (On Same Page) */}
      {showProfileModal && (
        <div className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xl max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header with Glass / Gradient Banner */}
            <div className="relative h-28 bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-900 p-6 flex items-start justify-between text-white">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-blue-200" />
                <span className="text-xs font-semibold tracking-wider uppercase text-blue-100">
                  NetSec Infotech Administrator Profile
                </span>
              </div>
              <button
                onClick={() => setShowProfileModal(false)}
                className="p-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Profile Avatar and Title overlap banner */}
            <div className="px-6 pb-6 -mt-12 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="flex items-end gap-4">
                  <div className="relative w-24 h-24 rounded-2xl overflow-hidden ring-4 ring-white shadow-lg bg-blue-950 shrink-0">
                    <img
                      src=""
                      alt="Himanshu Chavda"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 right-1 w-4 h-4 bg-emerald-500 border-2 border-white rounded-full"></span>
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-slate-900 tracking-tight">
                      {profileData.name}
                    </h3>
                    <p className="text-xs font-semibold text-blue-600 mt-0.5">{profileData.title}</p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 text-blue-700">
                        Level 5 Super Admin
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-700">
                        Online
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsEditingProfile(!isEditingProfile)}
                    className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-all flex items-center gap-1.5 shadow-2xs"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                    <span>{isEditingProfile ? 'Cancel Edit' : 'Edit Profile'}</span>
                  </button>
                </div>
              </div>

              {/* Editable Form or Read-only Grid */}
              {isEditingProfile ? (
                <form onSubmit={handleSaveProfile} className="space-y-4 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">Full Name</label>
                      <input
                        type="text"
                        value={profileData.name}
                        onChange={(e) => setProfileData({ ...profileData, name: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">Designation</label>
                      <input
                        type="text"
                        value={profileData.title}
                        onChange={(e) => setProfileData({ ...profileData, title: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">Email</label>
                      <input
                        type="email"
                        value={profileData.email}
                        onChange={(e) => setProfileData({ ...profileData, email: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">Phone</label>
                      <input
                        type="text"
                        value={profileData.phone}
                        onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">Location</label>
                      <input
                        type="text"
                        value={profileData.location}
                        onChange={(e) => setProfileData({ ...profileData, location: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">Department</label>
                      <input
                        type="text"
                        value={profileData.department}
                        onChange={(e) => setProfileData({ ...profileData, department: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(false)}
                      className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all"
                    >
                      Save Profile Changes
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4 pt-1">
                  {/* Detailed Information Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-2xl bg-slate-50/70 border border-slate-100 flex items-start gap-3">
                      <Mail className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-[11px] font-semibold text-slate-400">Email Address</p>
                        <p className="font-semibold text-slate-800">{profileData.email}</p>
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-slate-50/70 border border-slate-100 flex items-start gap-3">
                      <Phone className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-[11px] font-semibold text-slate-400">Direct Phone</p>
                        <p className="font-semibold text-slate-800">{profileData.phone}</p>
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-slate-50/70 border border-slate-100 flex items-start gap-3">
                      <Building className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-[11px] font-semibold text-slate-400">Department</p>
                        <p className="font-semibold text-slate-800">{profileData.department}</p>
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-slate-50/70 border border-slate-100 flex items-start gap-3">
                      <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-[11px] font-semibold text-slate-400">Location</p>
                        <p className="font-semibold text-slate-800">{profileData.location}</p>
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-slate-50/70 border border-slate-100 flex items-start gap-3">
                      <Clock className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-[11px] font-semibold text-slate-400">Employee ID</p>
                        <p className="font-semibold text-slate-800 font-mono">{profileData.employeeId}</p>
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-slate-50/70 border border-slate-100 flex items-start gap-3">
                      <Calendar className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-[11px] font-semibold text-slate-400">Joined NetSec</p>
                        <p className="font-semibold text-slate-800">{profileData.joinedDate}</p>
                      </div>
                    </div>
                  </div>

                  {/* Permissions & Security Badges */}
                  <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Key className="w-3.5 h-3.5 text-blue-600" />
                        <span>Security Clearances &amp; Privileges</span>
                      </h4>
                      <span className="text-[10px] text-blue-700 font-bold bg-blue-100 px-2 py-0.5 rounded-full">
                        Unrestricted
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {[
                        'HRMS Super Admin',
                        'Server Firewall Access',
                        'Team Management',
                        'Payroll Approver',
                        'Client & Invoice Audit',
                        'Recruitment Lead',
                      ].map((badge) => (
                        <span
                          key={badge}
                          className="px-2.5 py-1 bg-white border border-blue-200/80 rounded-lg text-[11px] font-semibold text-blue-800 shadow-2xs"
                        >
                          &bull; {badge}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      onClick={() => setShowProfileModal(false)}
                      className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
                    >
                      Done Preview
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. CREATIVE ACCOUNT SETTINGS MODAL */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <Settings className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Admin Account Settings</h3>
                  <p className="text-xs text-slate-400">Configure notifications, security &amp; system alerts.</p>
                </div>
              </div>
              <button
                onClick={() => setShowSettingsModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">Two-Factor Authentication (2FA)</p>
                  <p className="text-[11px] text-slate-500">Protect account with hardware OTP token</p>
                </div>
                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded-lg text-[10px]">
                  Enabled
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">Real-Time Security Webhooks</p>
                  <p className="text-[11px] text-slate-500">Push threat warnings directly to admin phone</p>
                </div>
                <span className="px-2 py-0.5 bg-blue-100 text-blue-800 font-bold rounded-lg text-[10px]">
                  Active
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">Auto Session Logout</p>
                  <p className="text-[11px] text-slate-500">Log out after 30 minutes of idle inactivity</p>
                </div>
                <span className="text-slate-600 font-semibold font-mono">30 Mins</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                onClick={() => {
                  setShowSettingsModal(false);
                  showGlobalToast('Settings Saved', 'Account preferences updated successfully!', 'success');
                }}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all"
              >
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. CREATIVE ACTIVITY LOG MODAL */}
      {showActivityModal && (
        <div className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <Activity className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Recent Admin Activity</h3>
                  <p className="text-xs text-slate-400">Audit trail of actions taken by Admin account</p>
                </div>
              </div>
              <button
                onClick={() => setShowActivityModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto text-xs pr-1">
              {[
                { action: 'Created new Team: Development Team', time: '10 mins ago', status: 'Success' },
                { action: 'Updated employee role for Meet Joshi', time: '45 mins ago', status: 'Success' },
                { action: 'Approved Leave Request #LV-2041', time: '2 hours ago', status: 'Approved' },
                { action: 'Generated Monthly Payroll Report for October', time: 'Yesterday, 5:30 PM', status: 'Exported' },
                { action: 'Assigned Security Policy v2.4 to all staff', time: '2 days ago', status: 'Broadcasted' },
              ].map((act, i) => (
                <div key={i} className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{act.action}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{act.time}</p>
                  </div>
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-lg shrink-0">
                    {act.status}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowActivityModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
              >
                Close Log
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
