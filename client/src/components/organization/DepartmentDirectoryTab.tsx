'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  Building2,
  Users,
  Mail,
  MapPin,
  LayoutGrid,
  List,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { apiJson } from '@/lib/api';
import type { OrgDepartmentsResponse } from './types';

export default function DepartmentDirectoryTab() {
  const [data, setData] = useState<OrgDepartmentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<OrgDepartmentsResponse>('/api/organization/departments');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to load department directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const filteredDepartments = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.departments
      .filter((d) => selectedDeptId === 'all' || d.id === selectedDeptId)
      .map((d) => {
        if (!q) return d;
        const matchingMembers = d.members.filter((m) =>
          `${m.name} ${m.designation} ${m.email} ${m.employeeId} ${d.name}`.toLowerCase().includes(q)
        );
        if (d.name.toLowerCase().includes(q)) return d;
        return { ...d, members: matchingMembers, memberCount: matchingMembers.length };
      })
      .filter((d) => d.members.length > 0 || !q);
  }, [data, searchQuery, selectedDeptId]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 h-[380px] flex flex-col items-center justify-center gap-3 text-slate-500">
        <RefreshCw className="w-6 h-6 animate-spin text-[#0d52b9]" />
        <p className="text-xs font-medium">Loading department directory...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 h-[340px] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle className="w-8 h-8 text-rose-500" />
        <p className="text-sm font-bold text-slate-800">{error || 'Unable to load directory'}</p>
        <button
          type="button"
          onClick={loadDirectory}
          className="px-4 py-2 bg-[#0d52b9] text-white rounded-xl text-xs font-semibold hover:bg-[#093f93] cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Department Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setSelectedDeptId('all')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            selectedDeptId === 'all'
              ? 'bg-blue-50/80 border-[#0d52b9] ring-1 ring-[#0d52b9]/20'
              : 'bg-white border-slate-200 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900">All Departments</span>
            <Building2 className="w-4 h-4 text-[#0d52b9]" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{data.totalEmployees}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">{data.totalDepartments} active units</p>
        </button>

        {data.departments.map((dept) => {
          const active = selectedDeptId === dept.id;
          return (
            <button
              key={dept.id}
              type="button"
              onClick={() => setSelectedDeptId(dept.id)}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                active
                  ? 'bg-blue-50/80 border-[#0d52b9] ring-1 ring-[#0d52b9]/20'
                  : 'bg-white border-slate-200 hover:border-blue-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 truncate">{dept.name}</span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold shrink-0">
                  {dept.memberCount}
                </span>
              </div>
              {dept.head && (
                <div className="flex items-center gap-2 mt-3">
                  <UserAvatar name={dept.head.name} src={dept.head.avatarImg} sizeClass="w-6 h-6 text-[9px]" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-800 truncate">{dept.head.name}</p>
                    <p className="text-[10px] text-slate-400 truncate">Lead</p>
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Search & View Toggle */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search members, designations, email..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80 w-fit">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`p-1.5 rounded-lg cursor-pointer ${
              viewMode === 'grid' ? 'bg-white text-[#0d52b9] shadow-2xs' : 'text-slate-500 hover:text-slate-800'
            }`}
            title="Grid View"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`p-1.5 rounded-lg cursor-pointer ${
              viewMode === 'list' ? 'bg-white text-[#0d52b9] shadow-2xs' : 'text-slate-500 hover:text-slate-800'
            }`}
            title="List View"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Grouped Directory */}
      {filteredDepartments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
          <Users className="w-8 h-8 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-bold text-slate-700">No matching directory entries</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredDepartments.map((dept) => (
            <div key={dept.id} className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-[#0d52b9]" />
                  <h3 className="text-sm font-bold text-slate-900">{dept.name}</h3>
                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0d52b9] text-[10px] font-bold">
                    {dept.members.length} {dept.members.length === 1 ? 'member' : 'members'}
                  </span>
                </div>
                {dept.head && (
                  <span className="text-[11px] text-slate-500 hidden sm:inline">
                    Head: <strong className="text-slate-700">{dept.head.name}</strong>
                  </span>
                )}
              </div>

              {viewMode === 'grid' ? (
                <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {dept.members.map((m) => (
                    <div key={m.id} className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-blue-300 transition-colors">
                      <div className="flex items-start gap-3">
                        <UserAvatar name={m.name} src={m.avatarImg} sizeClass="w-10 h-10 text-xs" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 truncate">{m.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">{m.designation}</p>
                          <div className="mt-2 space-y-1 text-[10px] text-slate-500">
                            {m.email && (
                              <div className="flex items-center gap-1.5 truncate">
                                <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate">{m.email}</span>
                              </div>
                            )}
                            {m.location && (
                              <div className="flex items-center gap-1.5 truncate">
                                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate">{m.location}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                        <th className="py-2.5 px-5">Employee</th>
                        <th className="py-2.5 px-4">ID</th>
                        <th className="py-2.5 px-4">Designation</th>
                        <th className="py-2.5 px-4">Email</th>
                        <th className="py-2.5 px-4">Work Type</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dept.members.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-5">
                            <div className="flex items-center gap-2.5">
                              <UserAvatar name={m.name} src={m.avatarImg} sizeClass="w-7 h-7 text-[10px]" />
                              <span className="font-semibold text-slate-900">{m.name}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-slate-500">{m.employeeId}</td>
                          <td className="py-2.5 px-4 text-slate-700">{m.designation}</td>
                          <td className="py-2.5 px-4 text-slate-500">{m.email}</td>
                          <td className="py-2.5 px-4 text-slate-600">{m.workType}</td>
                          <td className="py-2.5 px-4">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                              {m.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
