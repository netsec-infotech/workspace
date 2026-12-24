'use client';

import React from 'react';
import Link from 'next/link';
import { Home, Calendar, Bell, Sun, Search, ChevronDown } from 'lucide-react';

export default function ApplyLeavePage() {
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
          <span className="text-purple-600">HRMS</span>
          <span className="text-slate-300">&gt;</span>
          <span className="text-slate-900 font-bold">Apply for Leave</span>
        </div>

        <div>
          <h1 className="text-xl font-bold text-slate-900">Apply for Leave</h1>
          <p className="text-xs text-slate-500 mt-0.5">Submit casual, sick, earned leave or comp-off requests</p>
        </div>

        
      <div className="max-w-xl bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
        <h2 className="font-bold text-sm text-slate-900 pb-2 border-b border-slate-100">New Leave Request</h2>
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Leave Type</label>
            <select className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-medium">
              <option>Casual Leave (Balance: 6 / 12)</option>
              <option>Sick Leave (Balance: 4 / 8)</option>
              <option>Earned Leave (Balance: 10 / 18)</option>
              <option>Comp Off (Balance: 2 / 6)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Start Date</label>
              <input type="date" defaultValue="2024-05-24" className="w-full p-2.5 rounded-xl border border-slate-200 bg-white" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">End Date</label>
              <input type="date" defaultValue="2024-05-25" className="w-full p-2.5 rounded-xl border border-slate-200 bg-white" />
            </div>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Reason for Leave</label>
            <textarea rows={3} placeholder="Please provide reason for leave application..." className="w-full p-2.5 rounded-xl border border-slate-200" />
          </div>
          <button className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors">
            Submit Leave Request
          </button>
        </div>
      </div>
    
      </main>
    </div>
  );
}
