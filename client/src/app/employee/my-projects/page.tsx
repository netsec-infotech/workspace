'use client';

import React from 'react';
import Link from 'next/link';
import { Home, Calendar, Bell, Sun, Search, ChevronDown } from 'lucide-react';

export default function MyProjectsPage() {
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
          <span className="text-purple-600">MY WORK</span>
          <span className="text-slate-300">&gt;</span>
          <span className="text-slate-900 font-bold">My Projects</span>
        </div>

        <div>
          <h1 className="text-xl font-bold text-slate-900">My Projects</h1>
          <p className="text-xs text-slate-500 mt-0.5">Projects and client repositories you are actively collaborating on</p>
        </div>

        
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {[
          { name: 'NetSec Enterprise Workplace', client: 'Internal Platform', role: 'Full Stack Lead', progress: 92, status: 'Active' },
          { name: 'Quantum FinTech Cloud Infra', client: 'Quantum Labs Ltd', role: 'Infrastructure Developer', progress: 78, status: 'Active' },
          { name: 'Apex Logistics Cyber Defense', client: 'Apex Worldwide', role: 'Backend Specialist', progress: 85, status: 'Active' },
        ].map((proj, idx) => (
          <div key={idx} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold border border-blue-100">{proj.client}</span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">{proj.status}</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">{proj.name}</h3>
            <p className="text-xs text-slate-500 font-medium">Role: {proj.role}</p>
            <div className="space-y-1 pt-2 border-t border-slate-100">
              <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                <span>Progress</span>
                <span>{proj.progress}%</span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-blue-600 rounded-full" style={{ width: proj.progress + '%' }} />
              </div>
            </div>
          </div>
        ))}
      </div>
    
      </main>
    </div>
  );
}
