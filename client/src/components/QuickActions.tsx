'use client';

import React from 'react';
import Link from 'next/link';
import {
  Plus,
  ChevronRight,
  FileSpreadsheet,
  UserPlus,
  CheckSquare,
  BarChart3,
} from 'lucide-react';

export default function QuickActions() {
  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col justify-between h-full">
      <h3 className="text-sm font-bold text-slate-900 mb-3">Quick Actions</h3>

      <div className="space-y-2.5">
        {/* 1. Create New Project (Primary Blue) */}
        <Link
          href="/projects"
          className="flex items-center justify-between p-2.5 rounded-xl bg-gradient-to-r from-[#00194b] to-[#0d52b9] hover:opacity-95 text-white font-semibold text-xs transition-all shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center">
              <Plus className="w-3.5 h-3.5 text-white" />
            </div>
            <span>Create New Project</span>
          </div>
          <ChevronRight className="w-4 h-4 text-white/80" />
        </Link>

        {/* 2. Create Quotation */}
        <Link
          href="/quotations"
          className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 text-slate-800 font-semibold text-xs transition-all"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
              <FileSpreadsheet className="w-3.5 h-3.5" />
            </div>
            <span>Create Quotation</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>

        {/* 3. Add New Client */}
        <Link
          href="/clients"
          className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 text-slate-800 font-semibold text-xs transition-all"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-sky-100 text-sky-600 flex items-center justify-center">
              <UserPlus className="w-3.5 h-3.5" />
            </div>
            <span>Add New Client</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>

        {/* 4. Open Support Ticket */}
        <Link
          href="/tickets"
          className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 text-slate-800 font-semibold text-xs transition-all"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
              <CheckSquare className="w-3.5 h-3.5" />
            </div>
            <span>Open Support Ticket</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>

        {/* 5. Generate Report */}
        <Link
          href="/reports"
          className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-100 text-slate-800 font-semibold text-xs transition-all"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center">
              <BarChart3 className="w-3.5 h-3.5" />
            </div>
            <span>Generate Report</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>
      </div>
    </div>
  );
}
