'use client';

import React from 'react';
import Link from 'next/link';
import { Home, Calendar, Bell, Sun, Search, ChevronDown } from 'lucide-react';

export default function MyPerformancePage() {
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
                <img src="" alt="Himanshu" className="w-full h-full object-cover" />
              </div>
              <div className="leading-tight text-left hidden sm:block">
                <p className="text-xs font-bold text-slate-900">Himanshu Chavda</p>
                <p className="text-[11px] text-slate-400 font-medium">Employee</p>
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
          <span className="text-purple-600">PERFORMANCE</span>
          <span className="text-slate-300">&gt;</span>
          <span className="text-slate-900 font-bold">My Performance</span>
        </div>

        <div>
          <h1 className="text-xl font-bold text-slate-900">My Performance</h1>
          <p className="text-xs text-slate-500 mt-0.5">KPI scorecards, sprint velocity, and quarterly reviews</p>
        </div>

        
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs text-center space-y-2">
          <p className="text-xs font-semibold text-slate-500">Overall Rating (Q1 2024)</p>
          <p className="text-3xl font-black text-emerald-600">4.8 / 5.0</p>
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">Exceeds Expectations</span>
        </div>
        <div className="p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs text-center space-y-2">
          <p className="text-xs font-semibold text-slate-500">Sprint Delivery Rate</p>
          <p className="text-3xl font-black text-blue-600">96.5%</p>
          <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">Top 5% in Engineering</span>
        </div>
        <div className="p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs text-center space-y-2">
          <p className="text-xs font-semibold text-slate-500">Punctuality Score</p>
          <p className="text-3xl font-black text-purple-600">98.2%</p>
          <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-full">On-Time Check In</span>
        </div>
      </div>
    
      </main>
    </div>
  );
}
