'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Cake,
  Sparkles,
  Calendar,
  Building2,
  RefreshCw,
  AlertTriangle,
  UserPlus,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { apiJson } from '@/lib/api';
import type { OrgBirthdaysResponse, OrgNewHiresResponse } from './types';

const MONTHS = [
  'All Months',
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function BirthdayFolksTab() {
  const [data, setData] = useState<OrgBirthdaysResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [monthFilter, setMonthFilter] = useState<number>(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<OrgBirthdaysResponse>('/api/organization/birthdays');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to load birthdays.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!data) return [];
    if (monthFilter === 0) return data.birthdays;
    return data.birthdays.filter((b) => b.birthMonth === monthFilter);
  }, [data, monthFilter]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 h-[320px] flex flex-col items-center justify-center gap-3 text-slate-500">
        <RefreshCw className="w-6 h-6 animate-spin text-[#0d52b9]" />
        <p className="text-xs font-medium">Loading upcoming birthdays...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
        <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
        <p className="text-xs font-semibold text-slate-700">{error || 'Unable to load birthdays'}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Today</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{data.todayCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <Cake className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">This Month</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{data.thisMonthCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0d52b9] flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Total Listed</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{data.totalCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Calendar className="w-5 h-5" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex items-center justify-between gap-3">
        <span className="text-xs font-bold text-slate-800">Upcoming Birthdays</span>
        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(Number(e.target.value))}
          className="bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 px-3 py-1.5 rounded-xl"
        >
          {MONTHS.map((m, idx) => (
            <option key={m} value={idx}>{m}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
          <Cake className="w-8 h-8 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-bold text-slate-700">No birthdays in this selection</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((b) => (
            <div
              key={b.id}
              className={`rounded-2xl border p-4 shadow-2xs flex items-center gap-3.5 ${
                b.isToday
                  ? 'bg-gradient-to-r from-blue-50 to-indigo-50/60 border-[#0d52b9]/40'
                  : 'bg-white border-slate-200'
              }`}
            >
              <UserAvatar name={b.name} src={b.avatarImg} sizeClass="w-12 h-12 text-sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 truncate">{b.name}</p>
                <p className="text-[11px] text-slate-500 truncate">{b.designation}</p>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                    <Building2 className="w-2.5 h-2.5" />
                    {b.department}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      b.isToday
                        ? 'bg-[#0d52b9] text-white'
                        : b.isThisMonth
                        ? 'bg-blue-50 text-[#0d52b9]'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Cake className="w-2.5 h-2.5" />
                    {b.isToday ? 'Today!' : `${b.displayDate} (${b.daysUntil}d)`}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function NewHiresTab() {
  const [data, setData] = useState<OrgNewHiresResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<OrgNewHiresResponse>('/api/organization/new-hires');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to load new hires.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 h-[320px] flex flex-col items-center justify-center gap-3 text-slate-500">
        <RefreshCw className="w-6 h-6 animate-spin text-[#0d52b9]" />
        <p className="text-xs font-medium">Loading team joining history...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
        <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
        <p className="text-xs font-semibold text-slate-700">{error || 'Unable to load new hires'}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Last 30 Days</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{data.last30DaysCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <UserPlus className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Last 90 Days</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{data.last90DaysCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0d52b9] flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Active Workforce</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{data.totalCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {data.hires.map((h) => (
          <div key={h.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-start gap-3.5">
            <UserAvatar name={h.name} src={h.avatarImg} sizeClass="w-11 h-11 text-sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900 truncate">{h.name}</p>
                {h.isLast30Days && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold shrink-0">
                    New
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate">{h.designation}</p>
              <div className="flex items-center gap-2 mt-2 flex-wrap text-[10px] text-slate-500">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold">
                  {h.department}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-slate-400" />
                  Joined {h.formattedJoiningDate}
                </span>
              </div>
              {h.reportingManager && (
                <p className="text-[10px] text-slate-400 mt-1.5 truncate">
                  Reports to <strong className="text-slate-600">{h.reportingManager}</strong>
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
