'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Home, Calendar, Bell, Sun, Search, ChevronDown } from 'lucide-react';

export default function ProfilePage() {
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    let isFetching = false;
    let lastFetchAt = 0;

    const load = async () => {
      try {
        const stored = localStorage.getItem('netsec_user');
        const token = localStorage.getItem('token');
        let localUser: any = stored ? JSON.parse(stored) : null;
        if (localUser) setCurrentUser(localUser);

        if (!token) return;
        const now = Date.now();
        if (isFetching || now - lastFetchAt < 2000) return;
        isFetching = true;
        lastFetchAt = now;

        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const liveUser = await res.json();
          if (liveUser && liveUser.id) {
            setCurrentUser(liveUser);
            localStorage.setItem('netsec_user', JSON.stringify({ ...localUser, ...liveUser }));
          }
        }
      } catch (e) {
        console.error('Profile fetch error:', e);
      } finally {
        isFetching = false;
      }
    };
    load();
    window.addEventListener('netsec-auth-change', load);
    return () => window.removeEventListener('netsec-auth-change', load);
  }, []);

  const name = currentUser?.name || 'NetSec Employee';
  const role = currentUser?.role || 'Employee';
  const empId = currentUser?.employee_id || 'EMP001';
  const designation = currentUser?.designation || role;
  const department = currentUser?.department || 'Operations';
  const email = currentUser?.email || 'employee@netsecinfotech.com';
  const phone = currentUser?.phone || '+91 98765 00000';
  const location = currentUser?.location || 'Vadodara, Gujarat, India';
  const avatar = currentUser?.avatar_img || '';

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800 font-sans pb-12">
      {/* Top Header */}
      <div className="bg-white border-b border-slate-200/80 sticky top-0 z-30 px-6 py-3.5 shadow-2xs">
        <div className="flex items-center justify-between gap-4">
          <div className="relative max-w-md w-full">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              placeholder="Search..."
              className="w-full pl-10 pr-16 py-2 rounded-xl border border-slate-200/80 bg-slate-50/50 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-400 bg-white border border-slate-200 rounded">Ctrl K</span>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="flex items-center gap-2 px-3.5 py-1.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs font-semibold text-slate-700">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <span>Mon, 16 May 2024</span>
            </div>
            <button className="p-2 rounded-xl text-amber-500 hover:bg-slate-100">
              <Sun className="w-4.5 h-4.5" />
            </button>
            <div className="relative">
              <button className="p-2 rounded-xl text-slate-500 hover:bg-slate-100">
                <Bell className="w-4.5 h-4.5" />
                <span className="absolute top-1 -right-0.5 bg-red-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center border-2 border-white">5</span>
              </button>
            </div>
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="w-9 h-9 rounded-full overflow-hidden ring-2 ring-blue-50">
                <img src={avatar} alt={name} className="w-full h-full object-cover" />
              </div>
              <div className="leading-tight text-left hidden sm:block">
                <p className="text-xs font-bold text-slate-900">{name}</p>
                <p className="text-[11px] text-slate-400 font-medium">{role}</p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </div>
          </div>
        </div>
      </div>

      <main className="p-6 max-w-[1600px] mx-auto space-y-5">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Link href="/employee" className="w-6 h-6 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
            <Home className="w-3.5 h-3.5 text-purple-600" />
          </Link>
          <span className="text-purple-600">ACCOUNT</span>
          <span className="text-slate-300">&gt;</span>
          <span className="text-slate-900 font-bold">My Profile</span>
        </div>

        <div>
          <h1 className="text-xl font-bold text-slate-900">My Profile</h1>
          <p className="text-xs text-slate-500 mt-0.5">Personal employee profile, designation, and contact details</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs max-w-2xl space-y-5">
          <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
            <div className="w-16 h-16 rounded-full overflow-hidden ring-4 ring-blue-50">
              <img src={avatar} alt={name} className="w-full h-full object-cover" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{name}</h2>
              <p className="text-xs text-slate-500 font-medium">{empId} &bull; {designation} &bull; {department}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div><span className="text-slate-400 block">Work Email:</span><span className="font-bold text-slate-800">{email}</span></div>
            <div><span className="text-slate-400 block">Phone:</span><span className="font-bold text-slate-800">{phone}</span></div>
            <div><span className="text-slate-400 block">Location:</span><span className="font-bold text-slate-800">{location}</span></div>
            <div><span className="text-slate-400 block">Account Role:</span><span className="font-bold text-purple-700">{role}</span></div>
          </div>
        </div>
      </main>
    </div>
  );
}
