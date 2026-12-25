'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Header from '@/components/Header';
import { Users, ShieldAlert } from 'lucide-react';
import { getCurrentUser, checkModulePermission } from '@/utils/rbac';
import EmployeeTreeTab from '@/components/organization/EmployeeTreeTab';
import DepartmentTreeTab from '@/components/organization/DepartmentTreeTab';
import DepartmentDirectoryTab from '@/components/organization/DepartmentDirectoryTab';
import AnnouncementsTab from '@/components/organization/AnnouncementsTab';
import PoliciesTab from '@/components/organization/PoliciesTab';
import { BirthdayFolksTab, NewHiresTab } from '@/components/organization/PeopleHighlightsTabs';

type OrgTabId =
  | 'announcements'
  | 'policies'
  | 'employee-tree'
  | 'department-tree'
  | 'department-directory'
  | 'birthday-folks'
  | 'new-hires';

const TAB_META: Record<OrgTabId, { title: string; subtitle: string }> = {
  announcements: {
    title: 'Announcements',
    subtitle: 'Company-wide updates, notices, and leadership broadcasts.',
  },
  policies: {
    title: 'Policies',
    subtitle: 'Company handbook, policies, and employee acknowledgements synced with HRMS.',
  },
  'employee-tree': {
    title: 'Employee Tree',
    subtitle: 'Interactive employee reporting hierarchy synced live with HRMS.',
  },
  'department-tree': {
    title: 'Department Tree',
    subtitle: 'Expandable Organization → Department → Head → Employees hierarchy.',
  },
  'department-directory': {
    title: 'Department Directory',
    subtitle: 'Browse departments, leads, and team members across NetSec.',
  },
  'birthday-folks': {
    title: 'Birthday Folks',
    subtitle: 'Upcoming and monthly birthdays across active employees.',
  },
  'new-hires': {
    title: 'New Hires',
    subtitle: 'Recently joined employees sorted by joining date.',
  },
};

const TAB_PERM_KEY: Record<OrgTabId, string> = {
  announcements: 'org_announcements',
  policies: 'org_policies',
  'employee-tree': 'org_employee_tree',
  'department-tree': 'org_department_tree',
  'department-directory': 'org_department_directory',
  'birthday-folks': 'org_birthday_folks',
  'new-hires': 'org_new_hires',
};

function OrganizationContent() {
  const searchParams = useSearchParams();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [hydrated, setHydrated] = useState(false);

  const paramTab = searchParams.get('tab') || 'employee-tree';
  const activeTab: OrgTabId = paramTab in TAB_META ? (paramTab as OrgTabId) : 'employee-tree';
  const meta = TAB_META[activeTab];

  useEffect(() => {
    setCurrentUser(getCurrentUser());
    setHydrated(true);
    const sync = () => setCurrentUser(getCurrentUser());
    window.addEventListener('netsec-auth-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('netsec-auth-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('netsec-org-tab', { detail: activeTab }));
    }
  }, [activeTab]);

  const canViewTab = hydrated && checkModulePermission(TAB_PERM_KEY[activeTab], currentUser).view;
  const canManageEmployees = hydrated && checkModulePermission('employees', currentUser).view;

  return (
    <>
      <Header showSubheader={false} />

      <main className="p-4 sm:p-6 lg:p-7 space-y-5 max-w-[1720px] w-full mx-auto">
        {/* Page Heading */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{meta.title}</h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">{meta.subtitle}</p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            {canManageEmployees && (
              <Link
                href="/hrms/employees"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-[#0d52b9] hover:text-[#0d52b9] transition-colors shadow-2xs"
              >
                <Users className="w-3.5 h-3.5" />
                Manage Employees
              </Link>
            )}
            <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-400 font-medium">
              <Link href="/" className="hover:text-[#0d52b9] transition-colors">
                Home
              </Link>
              <span>&gt;</span>
              <Link href="/organization?tab=employee-tree" className="hover:text-[#0d52b9] transition-colors">
                Organization
              </Link>
              <span>&gt;</span>
              <span className="text-[#0d52b9] font-semibold">{meta.title}</span>
            </div>
          </div>
        </div>

        {/* Active View (strictly permission-gated before mounting or fetching data) */}
        <div>
          {!hydrated ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-400">
              Checking permissions...
            </div>
          ) : !canViewTab ? (
            <div className="bg-white rounded-2xl border border-rose-200 p-12 text-center space-y-2.5 max-w-lg mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-slate-900">Access Denied</h2>
              <p className="text-xs text-slate-500">
                You do not have permission to view <strong>{meta.title}</strong>. Contact your Super Admin if you need access.
              </p>
              <Link
                href="/"
                className="inline-flex items-center justify-center px-4 py-2 mt-2 rounded-xl bg-[#0d52b9] text-white text-xs font-semibold hover:bg-[#093f93]"
              >
                Return to Dashboard
              </Link>
            </div>
          ) : (
            <>
              {activeTab === 'announcements' && <AnnouncementsTab currentUser={currentUser} />}
              {activeTab === 'policies' && <PoliciesTab currentUser={currentUser} />}
              {activeTab === 'employee-tree' && <EmployeeTreeTab currentUser={currentUser} />}
              {activeTab === 'department-tree' && <DepartmentTreeTab />}
              {activeTab === 'department-directory' && <DepartmentDirectoryTab />}
              {activeTab === 'birthday-folks' && <BirthdayFolksTab />}
              {activeTab === 'new-hires' && <NewHiresTab />}
            </>
          )}
        </div>
      </main>
    </>
  );
}

export default function OrganizationPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-xs text-slate-500">Loading Organization Workspace...</div>
      }
    >
      <OrganizationContent />
    </Suspense>
  );
}
