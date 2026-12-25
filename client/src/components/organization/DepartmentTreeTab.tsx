'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Users,
  ChevronsUpDown,
  ChevronsDownUp,
  RefreshCw,
  AlertTriangle,
  Crown,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { apiJson } from '@/lib/api';
import type { OrgDepartmentsResponse } from './types';

export default function DepartmentTreeTab() {
  const [data, setData] = useState<OrgDepartmentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [expandedDepts, setExpandedDepts] = useState<Set<string>>(new Set());

  const loadDepartments = useCallback(async (showInactive = includeInactive) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<OrgDepartmentsResponse>(
        `/api/organization/departments?includeInactive=${showInactive ? 'true' : 'false'}`
      );
      setData(res);
      setExpandedDepts(new Set(res.departments.map((d) => d.id)));
    } catch (err: any) {
      setError(err?.message || 'Failed to load department hierarchy.');
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    loadDepartments(includeInactive);
  }, [includeInactive, loadDepartments]);

  const toggleDept = (id: string) => {
    setExpandedDepts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    if (!data) return;
    setExpandedDepts(new Set(data.departments.map((d) => d.id)));
  };

  const collapseAll = () => setExpandedDepts(new Set());

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 h-[420px] flex flex-col items-center justify-center gap-3 text-slate-500">
        <RefreshCw className="w-6 h-6 animate-spin text-[#0d52b9]" />
        <p className="text-xs font-medium">Loading department tree...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 h-[360px] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle className="w-8 h-8 text-rose-500" />
        <p className="text-sm font-bold text-slate-800">{error || 'Unable to load department tree'}</p>
        <button
          type="button"
          onClick={() => loadDepartments(includeInactive)}
          className="px-4 py-2 bg-[#0d52b9] text-white rounded-xl text-xs font-semibold hover:bg-[#093f93] cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
            <Building2 className="w-4 h-4 text-[#0d52b9]" />
            {data.totalDepartments} Departments
          </span>
          <span className="text-slate-300">•</span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Users className="w-3.5 h-3.5 text-slate-400" />
            {data.totalEmployees} Employees
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              className="rounded border-slate-300 text-[#0d52b9]"
            />
            Show Inactive
          </label>
          <button
            type="button"
            onClick={expandAll}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
          >
            <ChevronsUpDown className="w-3.5 h-3.5" />
            Expand All
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
          >
            <ChevronsDownUp className="w-3.5 h-3.5" />
            Collapse All
          </button>
        </div>
      </div>

      {/* Tree Canvas */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs overflow-x-auto">
        <div className="min-w-[320px]">
          {/* Root Organization Node */}
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-gradient-to-r from-[#00194b] to-[#0d52b9] text-white shadow-sm w-fit">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold leading-tight">NetSec InfoTech</h3>
              <p className="text-[11px] text-blue-100">
                {data.totalDepartments} Departments • {data.totalEmployees} Employees
              </p>
            </div>
          </div>

          {/* Departments Branch */}
          <div className="ml-5 pl-6 border-l-2 border-slate-200 pt-5 space-y-4">
            {data.departments.map((dept) => {
              const isExpanded = expandedDepts.has(dept.id);
              return (
                <div key={dept.id} className="relative">
                  {/* Horizontal connector */}
                  <div className="absolute -left-6 top-6 w-6 h-[2px] bg-slate-200" />

                  <div className="rounded-2xl border border-slate-200 bg-slate-50/40 overflow-hidden">
                    {/* Department Header Row */}
                    <button
                      type="button"
                      onClick={() => toggleDept(dept.id)}
                      className="w-full p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-blue-50/30 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-blue-50 text-[#0d52b9] flex items-center justify-center shrink-0">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-slate-900 truncate">{dept.name}</h4>
                          <p className="text-[11px] text-slate-500">
                            {dept.memberCount} {dept.memberCount === 1 ? 'member' : 'members'}
                            {dept.inactiveCount > 0 ? ` (${dept.inactiveCount} inactive)` : ''}
                            {' • '}
                            {dept.designations.length}{' '}
                            {dept.designations.length === 1 ? 'role' : 'roles'}
                          </p>
                        </div>
                      </div>

                      {dept.head && (
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 shrink-0">
                          <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <UserAvatar name={dept.head.name} src={dept.head.avatarImg} sizeClass="w-6 h-6 text-[10px]" />
                          <div className="text-left">
                            <p className="text-[11px] font-bold text-slate-800 leading-tight">{dept.head.name}</p>
                            <p className="text-[10px] text-slate-500 leading-tight">Dept Head / Lead</p>
                          </div>
                        </div>
                      )}
                    </button>

                    {/* Members under Department */}
                    {isExpanded && (
                      <div className="p-4 pt-3 border-t border-slate-100">
                        <div className="ml-3 pl-5 border-l-2 border-blue-200/70 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                          {dept.members.map((member) => {
                            const isHead = dept.head?.id === member.id;
                            return (
                              <div
                                key={member.id}
                                className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                                  isHead
                                    ? 'bg-blue-50/70 border-blue-200'
                                    : 'bg-white border-slate-200'
                                }`}
                              >
                                <UserAvatar name={member.name} src={member.avatarImg} sizeClass="w-9 h-9 text-xs" />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <p className="text-xs font-bold text-slate-900 truncate">{member.name}</p>
                                    {isHead && (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#0d52b9] text-white shrink-0">
                                        Lead
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500 truncate">{member.designation}</p>
                                  <p className="text-[10px] text-slate-400 truncate mt-0.5">
                                    {member.employeeId} • {member.workType || 'Office'}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
