'use client';

import React, { useEffect, useState } from 'react';
import Header from '@/components/Header';
import { apiJson } from '@/lib/api';
import OriginalSuperAdminDashboard from '@/components/dashboards/OriginalSuperAdminDashboard';
import DashboardEngine from '@/components/dashboard-engine/DashboardEngine';

export default function DashboardPage() {
  const [roleKey, setRoleKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = () => {
      setLoading(true);
      apiJson('/api/stats/role-dashboard')
        .then((res) => {
          if (active) {
            setRoleKey(res?.dashboardRole || 'employee');
            setError('');
          }
        })
        .catch((err: any) => {
          if (active) setError(err.message || 'Unable to load dashboard.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    window.addEventListener('netsec-auth-change', load);
    return () => {
      active = false;
      window.removeEventListener('netsec-auth-change', load);
    };
  }, []);

  // CRITICAL: Super Admin Dashboard remains 100% unchanged
  if (!loading && !error && roleKey === 'super_admin') {
    return <OriginalSuperAdminDashboard />;
  }

  return (
    <>
      <Header
        title="Dashboard"
        subtitle="NetSec Role-Based Workspace"
      />
      <main className="p-4 sm:p-6 lg:p-7 w-full flex-1">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-16 text-center text-sm text-slate-400">
            Loading your role-based dashboard...
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center text-xs text-[#DC4545]">
            {error}
          </div>
        ) : (
          <DashboardEngine />
        )}
      </main>
    </>
  );
}
