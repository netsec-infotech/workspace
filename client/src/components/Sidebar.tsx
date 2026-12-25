'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { NAVIGATION_REGISTRY } from '@/config/navigationRegistry';
import RoleSidebar from '@/components/RoleSidebar';
import {
  LayoutGrid,
  Layers,
  Users,
  FolderKanban,
  CreditCard,
  UserCheck,
  Users2,
  Calendar,
  BarChart3,
  Settings,
  ChevronDown,
  ChevronRight,
  Receipt,
  TrendingDown,
  Clock,
  TrendingUp,
  UserPlus,
  FileText,
  ShieldCheck,
  Shield,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  CheckSquare,
  CheckCircle2,
  LogOut,
  Repeat,
  Menu,
  X,
  Sliders,
} from 'lucide-react';

export function toggleMobileSidebar() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('netsec-toggle-mobile-sidebar'));
  }
}

interface SubMenuItem {
  name: string;
  href: string;
  icon: React.ElementType;
  permissionKey?: string;
}

interface MenuItem {
  name: string;
  href?: string;
  icon: React.ElementType;
  badge?: string;
  permissionKey?: string;
  subItems?: SubMenuItem[];
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [activeTeamTab, setActiveTeamTab] = useState<string>('users');
  const [activeOrgTab, setActiveOrgTab] = useState<string>('employee-tree');

  useEffect(() => {
    const syncTab = () => {
      if (typeof window !== 'undefined') {
        const q = new URLSearchParams(window.location.search);
        setActiveTeamTab(q.get('tab') === 'roles' ? 'roles' : 'users');
        setActiveOrgTab(q.get('tab') || 'employee-tree');
      }
    };
    const handleOrgEvent = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (typeof detail === 'string') setActiveOrgTab(detail);
      else syncTab();
    };
    syncTab();
    window.addEventListener('popstate', syncTab);
    window.addEventListener('netsec-team-tab', syncTab);
    window.addEventListener('netsec-org-tab', handleOrgEvent);
    return () => {
      window.removeEventListener('popstate', syncTab);
      window.removeEventListener('netsec-team-tab', syncTab);
      window.removeEventListener('netsec-org-tab', handleOrgEvent);
    };
  }, [pathname]);

  // Sync user state from localStorage and listen to auth changes
  useEffect(() => {
    const loadUser = () => {
      try {
        const stored = localStorage.getItem('netsec_user');
        if (stored) {
          setCurrentUser(JSON.parse(stored));
        } else {
          // Fallback user so sidebar navigation items are always rendered
          setCurrentUser({
            name: 'NetSec Admin',
            role: 'Super Admin',
            email: 'admin@netsecinfotech.com',
            permissions: ['all'],
          });
        }
      } catch (e) {
        console.error('Error loading stored user:', e);
      }
    };
    loadUser();
    window.addEventListener('netsec-auth-change', loadUser);

    // Responsive listeners for mobile drawer & desktop collapse
    const handleMobileToggle = () => setIsMobileOpen((prev) => !prev);
    const handleMobileClose = () => setIsMobileOpen(false);
    const handleDesktopToggle = () => setIsCollapsed((prev) => !prev);

    window.addEventListener('netsec-toggle-mobile-sidebar', handleMobileToggle);
    window.addEventListener('netsec-close-mobile-sidebar', handleMobileClose);
    window.addEventListener('netsec-toggle-desktop-sidebar', handleDesktopToggle);

    return () => {
      window.removeEventListener('netsec-auth-change', loadUser);
      window.removeEventListener('netsec-toggle-mobile-sidebar', handleMobileToggle);
      window.removeEventListener('netsec-close-mobile-sidebar', handleMobileClose);
      window.removeEventListener('netsec-toggle-desktop-sidebar', handleDesktopToggle);
    };
  }, []);

  // Auto-close mobile drawer on route navigation
  useEffect(() => {
    setIsMobileOpen(false);
  }, [pathname]);

  const handleSignOut = () => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('netsec_user');
        localStorage.removeItem('token');
        sessionStorage.clear();
        window.dispatchEvent(new Event('netsec-auth-change'));
      }
    } catch (e) {
      console.error('Logout error:', e);
    }
    router.push('/login');
  };

  // Single source of truth: derived directly from NAVIGATION_REGISTRY
  const masterMenuItems: MenuItem[] = NAVIGATION_REGISTRY.map((mod) => ({
    name: mod.name,
    href: mod.href,
    icon: mod.icon,
    permissionKey: mod.permissionKey || mod.id,
    subItems: mod.subItems?.map((sub) => ({
      name: sub.name,
      href: sub.href,
      icon: sub.icon,
      permissionKey: sub.permissionKey,
    })),
  }));

  // Effective User: fallback to Super Admin so menus are never empty
  const effectiveUser = currentUser || {
    name: 'NetSec Admin',
    role: 'Super Admin',
    email: 'admin@netsecinfotech.com',
    permissions: ['all'],
  };

  // RBAC Permission Check
  const userPermissions: any = effectiveUser.permissions || [];
  const isSuperAdmin =
    effectiveUser.role === 'Super Admin' ||
    effectiveUser.role === 'Super Administrator' ||
    (Array.isArray(userPermissions) && userPermissions.includes('all'));

  // Check if a specific module key is granted to the user
  const hasUserPerm = (key?: string): boolean => {
    if (!key) return true;
    if (isSuperAdmin) return true;
    const k = key.toLowerCase();

    // 1. Array of permission string keys
    if (Array.isArray(userPermissions)) {
      if (userPermissions.includes('all')) return true;
      const lowerArr = userPermissions.map((p: any) => String(p).toLowerCase());
      if (lowerArr.includes(k)) return true;
      // Direct sub-item aliases (e.g. 'tasks' and 'my_tasks' can both unlock task views)
      if (k === 'dashboard' && lowerArr.includes('dashboard_analytics')) return true;
      if (k === 'organization' && (lowerArr.includes('hrms') || lowerArr.includes('employees') || lowerArr.includes('team_view'))) return true;
      if (k === 'reports_analytics' && (lowerArr.includes('reports') || lowerArr.includes('reports_module'))) return true;
      return false;
    }

    // 2. Object map
    if (typeof userPermissions === 'object' && userPermissions !== null) {
      if (userPermissions.all) return true;
      if (userPermissions[k]) {
        if (typeof userPermissions[k] === 'boolean') return userPermissions[k];
        if (typeof userPermissions[k] === 'object' && userPermissions[k].view !== undefined) {
          return !!userPermissions[k].view;
        }
        return true;
      }
    }
    return false;
  };

  // Helper: check access for a child sub-item strictly
  const checkSubAccess = (sub: SubMenuItem, parentItem: MenuItem): boolean => {
    if (isSuperAdmin) return true;
    // If the user was granted the whole parent group explicitly (e.g. 'team', 'hrms', 'finance', 'organization')
    if (parentItem.permissionKey && Array.isArray(userPermissions)) {
      const lowerArr = userPermissions.map((p: any) => String(p).toLowerCase());
      if (lowerArr.includes(parentItem.permissionKey.toLowerCase())) {
        return true;
      }
      if (
        parentItem.permissionKey.toLowerCase() === 'organization' &&
        (lowerArr.includes('hrms') || lowerArr.includes('employees') || lowerArr.includes('team_view'))
      ) {
        return true;
      }
    }
    // Check specific sub-item key
    return hasUserPerm(sub.permissionKey);
  };

  // Helper: check access for top-level item without sub-items
  const checkTopLevelAccess = (item: MenuItem): boolean => {
    if (isSuperAdmin) return true;
    return hasUserPerm(item.permissionKey);
  };

  // Filter menu items and nested sub-items strictly based on permissions
  const menuItems: MenuItem[] = masterMenuItems
    .map((item) => {
      // If item has sub-items, only show sub-items that are specifically permitted
      if (item.subItems) {
        const allowedSubItems = item.subItems.filter((sub) => checkSubAccess(sub, item));
        // Only show parent if it has at least one permitted child sub-item
        if (allowedSubItems.length > 0) {
          return {
            ...item,
            subItems: allowedSubItems,
          };
        }
        return null;
      }

      // Top-level item without sub-items
      if (checkTopLevelAccess(item)) {
        return item;
      }

      return null;
    })
    .filter(Boolean) as MenuItem[];

  // Submenu helper
  const isSubItemActive = (sub: SubMenuItem) => {
    if (sub.name === 'Invoice & Quotation') {
      return pathname.startsWith('/invoices') || pathname.startsWith('/quotations');
    }
    if (sub.name === 'Users') {
      return (pathname === '/team' && activeTeamTab !== 'roles') || pathname.startsWith('/team/users');
    }
    if (sub.name === 'Role & Permission') {
      return pathname === '/team' && activeTeamTab === 'roles';
    }
    if (sub.href.startsWith('/organization?tab=')) {
      const tab = sub.href.split('tab=')[1];
      return pathname === '/organization' && activeOrgTab === tab;
    }
    if (sub.name === 'Overview') return pathname === '/hrms';
    return pathname === sub.href || pathname.startsWith(`${sub.href}/`);
  };

  const isParentActive = (item: MenuItem) => {
    if (item.subItems) {
      return item.subItems.some((sub) => isSubItemActive(sub));
    }
    if (item.href) {
      if (item.href === '/') return pathname === '/';
      return pathname === item.href || pathname.startsWith(`${item.href}/`);
    }
    return false;
  };

  // Expandable menus state
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({
    Finance: false,
    HRMS: true,
    Team: false,
  });

  useEffect(() => {
    setExpandedMenus((prev) => {
      const next = { ...prev };
      menuItems.forEach((item) => {
        if (item.subItems && isParentActive(item)) {
          next[item.name] = true;
        }
      });
      return next;
    });
  }, [pathname]);

  const toggleSubmenu = (menuName: string) => {
    if (isCollapsed) {
      setIsCollapsed(false);
      setExpandedMenus((prev) => ({ ...prev, [menuName]: true }));
    } else {
      setExpandedMenus((prev) => ({ ...prev, [menuName]: !prev[menuName] }));
    }
  };

  if (pathname === '/login') return null;

  // Dedicated permission-aware sidebar for non-Super-Admin users; Super Admin sidebar below remains 100% unchanged
  if (!isSuperAdmin) {
    return <RoleSidebar user={effectiveUser} />;
  }

  return (
    <>
      {/* Floating Action Button for Mobile Screens */}
      <button
        type="button"
        onClick={() => setIsMobileOpen(true)}
        className="fixed bottom-5 right-5 z-40 md:hidden flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-[#00194b] to-[#0d52b9] text-white rounded-full shadow-2xl border border-white/20 active:scale-95 transition-all text-xs font-bold hover:shadow-blue-900/30 cursor-pointer"
        aria-label="Open Menu"
      >
        <Menu className="w-4 h-4" />
        <span>Menu</span>
      </button>

      {/* ======================================================== */}
      {/* 1. MOBILE DRAWER (For Phones & Displays < md) */}
      {/* ======================================================== */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          {/* Dark Backdrop Overlay */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
            onClick={() => setIsMobileOpen(false)}
            aria-hidden="true"
          />

          {/* Sliding Off-canvas Drawer Panel */}
          <aside
            className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-2xl flex flex-col z-50 select-none animate-in slide-in-from-left duration-300 font-sans"
            aria-label="Mobile Navigation Drawer"
          >
            {/* Drawer Header: Centered Logo + Close X */}
            <div className="h-20 px-4 flex items-center justify-between border-b border-slate-100 bg-white shrink-0">
              <Link
                href="/"
                onClick={() => setIsMobileOpen(false)}
                className="flex items-center overflow-hidden"
              >
                <img
                  src="/logo.png"
                  alt="NetSec InfoTech"
                  className="h-12 w-auto max-w-[200px] object-contain"
                />
              </Link>

              <button
                type="button"
                onClick={() => setIsMobileOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                aria-label="Close menu"
                title="Close navigation menu"
              >
                <X className="w-5 h-5 text-slate-600" />
              </button>
            </div>

            {/* Mobile User Profile Info */}
            {effectiveUser && (
              <div className="p-3 border-b border-slate-100 bg-slate-50/70">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full overflow-hidden bg-gradient-to-tr from-[#00194b] to-[#0d52b9] text-white font-bold flex items-center justify-center shrink-0">
                    <img
                      src={
                        effectiveUser?.avatar_img ||
                        ''
                      }
                      alt={effectiveUser?.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{effectiveUser.name}</p>
                    <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                      {effectiveUser.role}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Mobile Nav Links */}
            <nav className="p-3 space-y-1.5 flex-1 overflow-y-auto sidebar-scrollbar text-xs">
              {menuItems.map((item) => {
                const hasChildren = !!item.subItems && item.subItems.length > 0;
                const isActive = isParentActive(item);
                const isExpanded = !!expandedMenus[item.name];
                const Icon = item.icon;

                if (hasChildren) {
                  return (
                    <div key={item.name} className="relative">
                      <button
                        type="button"
                        onClick={() => toggleSubmenu(item.name)}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-all group cursor-pointer ${
                          isActive
                            ? 'bg-blue-50/90 text-blue-700 font-semibold border border-blue-100/80 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/90'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`w-[18px] h-[18px] shrink-0 ${
                              isActive ? 'text-blue-600' : 'text-slate-500'
                            }`}
                          />
                          <span className="truncate">{item.name}</span>
                        </div>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ${
                            isExpanded ? 'rotate-180 text-blue-600' : ''
                          }`}
                        />
                      </button>

                      {isExpanded && (
                        <div className="ml-4 pl-3.5 border-l border-slate-200/80 space-y-1 mt-1 mb-1.5 animate-in fade-in slide-in-from-top-1">
                          {item.subItems!.map((sub) => {
                            const isSubActive = isSubItemActive(sub);
                            const SubIcon = sub.icon;
                            return (
                              <Link
                                key={sub.name}
                                href={sub.href}
                                onClick={() => {
                                  setIsMobileOpen(false);
                                  if (sub.name === 'Users') {
                                    setActiveTeamTab('users');
                                    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('netsec-team-tab', { detail: 'all' }));
                                  } else if (sub.name === 'Role & Permission') {
                                    setActiveTeamTab('roles');
                                    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('netsec-team-tab', { detail: 'roles' }));
                                  } else if (sub.href.startsWith('/organization?tab=')) {
                                    const orgTab = sub.href.split('tab=')[1];
                                    setActiveOrgTab(orgTab);
                                    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('netsec-org-tab', { detail: orgTab }));
                                  }
                                }}
                                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition-all font-medium ${
                                  isSubActive
                                    ? 'bg-[#155EEF] text-white font-semibold shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                                }`}
                              >
                                <SubIcon className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{sub.name}</span>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div key={item.name}>
                    <Link
                      href={item.href!}
                      onClick={() => setIsMobileOpen(false)}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-all group ${
                        isActive
                          ? 'bg-gradient-to-r from-[#00194b] to-[#0d52b9] text-white shadow-sm shadow-[#00194b]/20 font-semibold'
                          : 'text-slate-600 hover:text-[#00194b] hover:bg-slate-50/90'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={`w-[18px] h-[18px] shrink-0 ${
                            isActive ? 'text-white' : 'text-slate-500'
                          }`}
                        />
                        <span className="truncate">{item.name}</span>
                      </div>
                      {item.badge && (
                        <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 shadow-2xs">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </div>
                );
              })}
            </nav>

            {/* Mobile Drawer Footer */}
            <div className="p-3 border-t border-slate-100 bg-slate-50/60 shrink-0">
              <p className="text-[11px] font-bold text-slate-800">NetSec Workplace</p>
              <p className="text-[10px] text-slate-400">Mobile Responsive Navigation</p>
            </div>
          </aside>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. DESKTOP & LAPTOP SIDEBAR (Visible on Laptops, Desktops & Displays >= md) */}
      {/* ======================================================== */}
      <aside
        className={`hidden md:flex ${
          isCollapsed ? 'w-[76px]' : 'w-64'
        } h-screen sticky top-0 bg-white border-r border-slate-200/80 flex-col shrink-0 select-none z-40 shadow-xs transition-all duration-300 ease-in-out font-sans`}
      >
      {/* 1. BRANDING HEADER: Centered Logo matching Topbar height & border line */}
      <div
        className={`h-[84px] ${
          isCollapsed ? 'px-2' : 'px-3'
        } flex items-center justify-center border-b border-slate-200/80 shrink-0 bg-white transition-all relative`}
      >
        {!isCollapsed ? (
          <div className="w-full flex items-center justify-between relative">
            <Link
              href="/"
              className="flex items-center group overflow-hidden"
              title="NetSec InfoTech"
            >
              <img
                src="/logo.png"
                alt="NetSec InfoTech Logo"
                className="w-auto max-w-[205px] object-contain group-hover:scale-105 transition-transform duration-200"
                style={{ height: '62px' }}
              />
            </Link>

            <button
              onClick={() => setIsCollapsed(true)}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors shrink-0"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="w-full flex flex-col items-center justify-center gap-1.5">
            <Link
              href="/"
              className="h-12 w-12 rounded-xl bg-blue-50/80 border border-blue-100 flex items-center justify-center p-1.5 shadow-2xs hover:scale-105 transition-transform"
              title="NetSec InfoTech"
            >
              <img
                src="/logo-icon.png"
                alt="NetSec"
                className="w-full h-full object-contain"
              />
            </Link>
            <button
              onClick={() => setIsCollapsed(false)}
              className="p-1 text-slate-400 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors"
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* 2. NAVIGATION MENU LIST (Role-filtered) */}
      <nav className="p-3 space-y-1.5 flex-1 overflow-y-auto overflow-x-hidden sidebar-scrollbar text-xs">
        {menuItems.map((item) => {
          const hasChildren = !!item.subItems && item.subItems.length > 0;
          const isActive = isParentActive(item);
          const isExpanded = !!expandedMenus[item.name];
          const Icon = item.icon;

          if (hasChildren) {
            return (
              <div
                key={item.name}
                className="relative"
                onMouseEnter={() => setHoveredItem(item.name)}
                onMouseLeave={() => setHoveredItem(null)}
              >
                {/* Parent Menu Button */}
                <button
                  type="button"
                  onClick={() => toggleSubmenu(item.name)}
                  className={`w-full flex items-center ${
                    isCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3.5 py-2.5'
                  } rounded-xl text-[13px] font-medium transition-all group cursor-pointer ${
                    isActive
                      ? 'bg-blue-50/90 text-blue-700 font-semibold border border-blue-100/80 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/90'
                  }`}
                  title={isCollapsed ? `${item.name} (Click to expand)` : undefined}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 transition-transform group-hover:scale-110 ${
                        isActive ? 'text-blue-600' : 'text-slate-500'
                      }`}
                    />
                    {!isCollapsed && <span className="truncate">{item.name}</span>}
                  </div>

                  {!isCollapsed && (
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ${
                        isExpanded ? 'rotate-180 text-blue-600' : ''
                      }`}
                    />
                  )}
                </button>

                {/* Submenu Accordion */}
                {!isCollapsed && isExpanded && (
                  <div className="ml-4 pl-3.5 border-l border-slate-200/80 space-y-1 mt-1 mb-1.5 animate-in fade-in slide-in-from-top-1">
                    {item.subItems!.map((sub) => {
                      const isSubActive = isSubItemActive(sub);
                      const SubIcon = sub.icon;

                      return (
                        <Link
                          key={sub.name}
                          href={sub.href}
                          onClick={() => {
                            if (sub.name === 'Users') {
                              setActiveTeamTab('users');
                              if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('netsec-team-tab', { detail: 'all' }));
                            } else if (sub.name === 'Role & Permission') {
                              setActiveTeamTab('roles');
                              if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('netsec-team-tab', { detail: 'roles' }));
                            } else if (sub.href.startsWith('/organization?tab=')) {
                              const orgTab = sub.href.split('tab=')[1];
                              setActiveOrgTab(orgTab);
                              if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('netsec-org-tab', { detail: orgTab }));
                            }
                          }}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition-all font-medium ${
                            isSubActive
                              ? 'bg-[#155EEF] text-white font-semibold shadow-xs'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                          }`}
                        >
                          <SubIcon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isSubActive ? 'text-white' : 'text-slate-400'
                            }`}
                          />
                          <span className="truncate">{sub.name}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}

                {/* Popover on Collapsed */}
                {isCollapsed && hoveredItem === item.name && (
                  <div className="absolute left-[70px] top-0 ml-1 z-50 w-52 bg-white/95 backdrop-blur-xl rounded-2xl shadow-xl border border-slate-200/90 p-2.5 animate-in fade-in zoom-in-95">
                    <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1.5 flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-900">{item.name}</span>
                      <span className="text-[10px] text-blue-600 font-semibold bg-blue-50 px-1.5 py-0.5 rounded-md">
                        {item.subItems!.length} items
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      {item.subItems!.map((sub) => {
                        const isSubActive = isSubItemActive(sub);
                        const SubIcon = sub.icon;

                        return (
                          <Link
                            key={sub.name}
                            href={sub.href}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs transition-all ${
                              isSubActive
                                ? 'bg-blue-600 text-white font-semibold shadow-xs'
                                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 font-medium'
                            }`}
                          >
                            <SubIcon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{sub.name}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          }

          // Single Top-Level Navigation Link
          return (
            <div
              key={item.name}
              className="relative"
              onMouseEnter={() => setHoveredItem(item.name)}
              onMouseLeave={() => setHoveredItem(null)}
            >
              <Link
                href={item.href!}
                className={`flex items-center ${
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3.5 py-2.5'
                } rounded-xl text-[13px] font-medium transition-all group ${
                  isActive
                    ? 'bg-gradient-to-r from-[#00194b] to-[#0d52b9] text-white shadow-sm shadow-[#00194b]/20 font-semibold'
                    : 'text-slate-600 hover:text-[#00194b] hover:bg-slate-50/90'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 transition-transform group-hover:scale-110 ${
                      isActive ? 'text-white' : 'text-slate-500'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.name}</span>}
                </div>

                {!isCollapsed && item.badge && (
                  <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 shadow-2xs">
                    {item.badge}
                  </span>
                )}
              </Link>

              {isCollapsed && hoveredItem === item.name && (
                <div className="absolute left-[70px] top-1/2 -translate-y-1/2 ml-1 z-50 px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-lg whitespace-nowrap pointer-events-none animate-in fade-in zoom-in-95">
                  {item.name}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* 3. SIDEBAR FOOTER: Workspace Info & Collapse Toggle */}
      <div className="p-3 border-t border-slate-100 shrink-0 bg-white space-y-2">
        {!isCollapsed ? (
          <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50/80 border border-slate-100">
            <div className="min-w-0 flex-1 pr-2">
              <p className="text-[11px] font-bold text-slate-800 truncate">
                NetSec Workspace
              </p>
              <p className="text-[10px] text-slate-400 font-medium truncate">
                Production Environment
              </p>
            </div>
            <button
              onClick={() => setIsCollapsed(true)}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors shrink-0 cursor-pointer"
              title="Collapse Sidebar"
              aria-label="Collapse Sidebar"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex justify-center">
            <button
              onClick={() => setIsCollapsed(false)}
              className="p-2 text-slate-400 hover:text-blue-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              title="Expand Sidebar"
              aria-label="Expand Sidebar"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
  </>
  );
}
