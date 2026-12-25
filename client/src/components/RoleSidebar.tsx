'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutGrid,
  User,
  Bell,
  Megaphone,
  CheckCircle2,
  CheckSquare,
  FolderKanban,
  ClipboardCheck,
  Calendar,
  Users,
  GitBranch,
  Building2,
  Clock,
  CalendarOff,
  TrendingUp,
  CreditCard,
  Layers,
  BarChart3,
  Settings,
  HelpCircle,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  /** Empty / undefined means visible to all authenticated non-Super-Admin users */
  permKeys?: string[];
  match?: (pathname: string, search: string) => boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const ROLE_SIDEBAR_GROUPS: NavGroup[] = [
  {
    title: 'Main',
    items: [
      { label: 'Dashboard', href: '/', icon: LayoutGrid, permKeys: ['dashboard'], match: (p) => p === '/' },
      { label: 'My Profile', href: '/profile', icon: User, match: (p) => p.startsWith('/profile') },
      { label: 'Notifications', href: '/employee/notifications', icon: Bell, permKeys: ['settings_notifications', 'dashboard'], match: (p) => p.startsWith('/employee/notifications') },
      { label: 'Announcements', href: '/organization?tab=announcements', icon: Megaphone, permKeys: ['org_announcements'], match: (p, s) => p === '/organization' && s.includes('tab=announcements') },
    ],
  },
  {
    title: 'Work Management',
    items: [
      { label: 'My Tasks', href: '/tasks?scope=mine&view=list', icon: CheckCircle2, permKeys: ['my_tasks'], match: (p, s) => p === '/tasks' && s.includes('scope=mine') },
      { label: 'Team Tasks', href: '/tasks?scope=all&view=list', icon: CheckSquare, permKeys: ['tasks'], match: (p, s) => p === '/tasks' && s.includes('scope=all') },
      { label: 'Projects', href: '/projects', icon: FolderKanban, permKeys: ['projects'], match: (p) => p.startsWith('/projects') },
      { label: 'Task Reviews', href: '/tasks?view=board', icon: ClipboardCheck, permKeys: ['tasks_board'], match: (p, s) => p === '/tasks' && s.includes('view=board') },
      { label: 'Calendar', href: '/calendar', icon: Calendar, permKeys: ['calendar', 'tasks_calendar'], match: (p) => p.startsWith('/calendar') },
    ],
  },
  {
    title: 'Organization',
    items: [
      { label: 'Employee Directory', href: '/organization?tab=department-directory', icon: Users, permKeys: ['org_department_directory'], match: (p, s) => p === '/organization' && s.includes('tab=department-directory') },
      { label: 'Employee Tree', href: '/organization?tab=employee-tree', icon: GitBranch, permKeys: ['org_employee_tree'], match: (p, s) => p === '/organization' && (s === '' || s.includes('tab=employee-tree')) },
      { label: 'Department Tree', href: '/organization?tab=department-tree', icon: Building2, permKeys: ['org_department_tree'], match: (p, s) => p === '/organization' && s.includes('tab=department-tree') },
      { label: 'Attendance', href: '/hrms/attendance', icon: Clock, permKeys: ['attendance'], match: (p) => p.startsWith('/hrms/attendance') },
      { label: 'Leave Management', href: '/hrms/leave', icon: CalendarOff, permKeys: ['leave'], match: (p) => p.startsWith('/hrms/leave') },
    ],
  },
  {
    title: 'Business Modules',
    items: [
      { label: 'Sales & CRM', href: '/crm', icon: TrendingUp, permKeys: ['crm_dashboard', 'crm_leads', 'crm_pipeline'], match: (p) => p.startsWith('/crm') },
      { label: 'Finance', href: '/invoices', icon: CreditCard, permKeys: ['finance', 'invoices', 'payments', 'expenses'], match: (p) => p.startsWith('/invoices') || p.startsWith('/payments') || p.startsWith('/finance') },
      { label: 'Services', href: '/services', icon: Layers, permKeys: ['services'], match: (p) => p.startsWith('/services') },
      { label: 'Reports', href: '/reports', icon: BarChart3, permKeys: ['reports', 'reports_analytics', 'task_reports', 'crm_reports', 'itsm_reports'], match: (p) => p.startsWith('/reports') },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'My Preferences', href: '/employee/settings', icon: Settings, match: (p) => p.startsWith('/employee/settings') },
      { label: 'Help & Support', href: '/itsm/portal', icon: HelpCircle, permKeys: ['itsm_portal'], match: (p) => p.startsWith('/itsm/portal') },
    ],
  },
];

function userHasAnyPerm(user: any, keys?: string[]): boolean {
  if (!keys || keys.length === 0) return true;
  const perms = user?.permissions;
  if (!perms) return false;
  if (Array.isArray(perms)) {
    const lower = perms.map((p: any) => String(p).toLowerCase());
    if (lower.includes('all')) return true;
    return keys.some((k) => lower.includes(k.toLowerCase()) || lower.includes(`${k.toLowerCase()}:view`));
  }
  if (typeof perms === 'object') {
    if (perms.all) return true;
    return keys.some((k) => {
      const val = perms[k] ?? perms[k.toLowerCase()];
      if (typeof val === 'boolean') return val;
      if (val && typeof val === 'object') return Boolean(val.view);
      return false;
    });
  }
  return false;
}

export default function RoleSidebar({ user }: { user: any }) {
  const pathname = usePathname();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [searchStr, setSearchStr] = useState('');

  useEffect(() => {
    const syncSearch = () => {
      if (typeof window !== 'undefined') setSearchStr(window.location.search || '');
    };
    syncSearch();
    window.addEventListener('popstate', syncSearch);
    window.addEventListener('netsec-org-tab', syncSearch);
    return () => {
      window.removeEventListener('popstate', syncSearch);
      window.removeEventListener('netsec-org-tab', syncSearch);
    };
  }, [pathname]);

  useEffect(() => {
    const toggleMobile = () => setIsMobileOpen((v) => !v);
    const closeMobile = () => setIsMobileOpen(false);
    const toggleDesktop = () => setIsCollapsed((v) => !v);
    window.addEventListener('netsec-toggle-mobile-sidebar', toggleMobile);
    window.addEventListener('netsec-close-mobile-sidebar', closeMobile);
    window.addEventListener('netsec-toggle-desktop-sidebar', toggleDesktop);
    return () => {
      window.removeEventListener('netsec-toggle-mobile-sidebar', toggleMobile);
      window.removeEventListener('netsec-close-mobile-sidebar', closeMobile);
      window.removeEventListener('netsec-toggle-desktop-sidebar', toggleDesktop);
    };
  }, []);

  useEffect(() => {
    setIsMobileOpen(false);
  }, [pathname]);

  if (pathname === '/login') return null;

  const visibleGroups = ROLE_SIDEBAR_GROUPS.map((g) => ({
    title: g.title,
    items: g.items.filter((it) => userHasAnyPerm(user, it.permKeys)),
  })).filter((g) => g.items.length > 0);

  const renderLinks = (collapsed: boolean, closeOnNav = false) => (
    <nav className="p-3 space-y-4 flex-1 overflow-y-auto overflow-x-hidden sidebar-scrollbar text-xs">
      {visibleGroups.map((group) => (
        <div key={group.title} className="space-y-1">
          {!collapsed && (
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {group.title}
            </p>
          )}
          {group.items.map((item) => {
            const Icon = item.icon;
            const active = item.match ? item.match(pathname, searchStr) : pathname === item.href;
            return (
              <Link
                key={item.label}
                href={item.href}
                title={collapsed ? item.label : undefined}
                onClick={() => {
                  if (closeOnNav) setIsMobileOpen(false);
                  if (item.href.includes('?')) {
                    const nextQ = `?${item.href.split('?')[1]}`;
                    setSearchStr(nextQ);
                  }
                }}
                className={`flex items-center ${
                  collapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3.5 py-2'
                } rounded-xl text-[13px] font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#00194b] to-[#0d52b9] text-white shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-[#00194b] hover:bg-slate-50/90'
                }`}
              >
                <Icon className={`w-[17px] h-[17px] shrink-0 ${active ? 'text-white' : 'text-slate-500'}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <>
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={() => setIsMobileOpen(false)} />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-2xl flex flex-col z-50 font-sans">
            <div className="h-20 px-4 flex items-center justify-between border-b border-slate-100 shrink-0">
              <Link href="/" onClick={() => setIsMobileOpen(false)}>
                <img src="/logo.png" alt="NetSec InfoTech" className="h-12 w-auto max-w-[200px] object-contain" />
              </Link>
              <button
                type="button"
                onClick={() => setIsMobileOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2.5">
              <UserAvatar name={user?.name} src={user?.avatar_img} sizeClass="w-9 h-9 text-xs" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 truncate">{user?.name || 'User'}</p>
                <p className="text-[10px] font-bold text-[#0d52b9] uppercase tracking-wider truncate">{user?.role}</p>
              </div>
            </div>
            {renderLinks(false, true)}
          </aside>
        </div>
      )}

      <aside
        className={`hidden md:flex ${
          isCollapsed ? 'w-[76px]' : 'w-64'
        } h-screen sticky top-0 bg-white border-r border-slate-200/80 flex-col shrink-0 select-none z-40 shadow-xs transition-all duration-300 font-sans`}
      >
        <div className={`h-[84px] ${isCollapsed ? 'px-2' : 'px-3'} flex items-center justify-center border-b border-slate-200/80 shrink-0`}>
          {!isCollapsed ? (
            <div className="w-full flex items-center justify-between">
              <Link href="/" className="flex items-center overflow-hidden">
                <img src="/logo.png" alt="NetSec InfoTech" className="w-auto max-w-[205px] object-contain" style={{ height: '62px' }} />
              </Link>
              <button
                type="button"
                onClick={() => setIsCollapsed(true)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
                title="Collapse sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="w-full flex flex-col items-center gap-1.5">
              <Link href="/" className="h-12 w-12 rounded-xl bg-blue-50/80 border border-blue-100 flex items-center justify-center p-1.5">
                <img src="/logo-icon.png" alt="NetSec" className="w-full h-full object-contain" />
              </Link>
              <button
                type="button"
                onClick={() => setIsCollapsed(false)}
                className="p-1 text-slate-400 hover:text-[#0d52b9] hover:bg-slate-100 rounded-lg cursor-pointer"
                title="Expand sidebar"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {renderLinks(isCollapsed)}

        <div className="p-3 border-t border-slate-100 shrink-0 bg-white">
          {!isCollapsed ? (
            <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50/80 border border-slate-100">
              <UserAvatar name={user?.name} src={user?.avatar_img} sizeClass="w-8 h-8 text-[11px]" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-slate-800 truncate">{user?.name || 'User'}</p>
                <p className="text-[10px] text-slate-400 font-medium truncate">{user?.role || 'Member'}</p>
              </div>
            </div>
          ) : (
            <div className="flex justify-center">
              <UserAvatar name={user?.name} src={user?.avatar_img} sizeClass="w-9 h-9 text-xs" />
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
