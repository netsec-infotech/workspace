'use client';

import React, { useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { ChevronDown } from 'lucide-react';

interface TrendPoint {
  month: string;
  inProgress: number;
  completed: number;
  onHold: number;
  canceled: number;
}

interface Props {
  data?: TrendPoint[];
}

const defaultTrendData: TrendPoint[] = [
  { month: 'Jan', inProgress: 8, completed: 5, onHold: 2, canceled: 1 },
  { month: 'Feb', inProgress: 10, completed: 5, onHold: 2, canceled: 1 },
  { month: 'Mar', inProgress: 10, completed: 6, onHold: 2, canceled: 1 },
  { month: 'Apr', inProgress: 14, completed: 8, onHold: 3, canceled: 2 },
  { month: 'May', inProgress: 15, completed: 10, onHold: 4, canceled: 2 },
  { month: 'Jun', inProgress: 14, completed: 9, onHold: 3, canceled: 2 },
];

export default function ProjectTrendChart({ data = defaultTrendData }: Props) {
  const [period, setPeriod] = useState('Last 6 Months');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col justify-between h-full">
      {/* Header with Dropdown */}
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-bold text-slate-900">Project Trend</h3>

        <div className="relative">
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200/80 rounded-xl px-2.5 py-1 hover:bg-slate-50 transition-colors"
          >
            <span>{period}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>
          {dropdownOpen && (
            <div className="absolute right-0 mt-1 w-32 bg-white rounded-xl shadow-lg border border-slate-100 py-1 z-20">
              {['Last 30 Days', 'Last 3 Months', 'Last 6 Months', 'This Year'].map((p) => (
                <button
                  key={p}
                  onClick={() => {
                    setPeriod(p);
                    setDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs ${
                    period === p ? 'text-blue-600 font-bold bg-blue-50/50' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="w-full h-48 my-auto">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tick={{ fill: '#94a3b8', fontSize: 10 }}
              dy={5}
            />
            <YAxis
              domain={[0, 20]}
              ticks={[0, 5, 10, 15, 20]}
              tickLine={false}
              axisLine={false}
              tick={{ fill: '#94a3b8', fontSize: 10 }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'rgba(255, 255, 255, 0.95)',
                borderRadius: '12px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                border: 'none',
                fontSize: '11px',
              }}
            />
            <Line
              type="monotone"
              dataKey="inProgress"
              name="In Progress"
              stroke="#00194b"
              strokeWidth={2.5}
              dot={{ r: 3, fill: '#00194b' }}
            />
            <Line
              type="monotone"
              dataKey="completed"
              name="Completed"
              stroke="#10b981"
              strokeWidth={2.5}
              dot={{ r: 3, fill: '#10b981' }}
            />
            <Line
              type="monotone"
              dataKey="onHold"
              name="On Hold"
              stroke="#f59e0b"
              strokeWidth={2}
              dot={{ r: 2.5, fill: '#f59e0b' }}
            />
            <Line
              type="monotone"
              dataKey="canceled"
              name="Canceled"
              stroke="#ef4444"
              strokeWidth={2}
              dot={{ r: 2.5, fill: '#ef4444' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-4 pt-2 border-t border-slate-50 text-[11px] font-semibold text-slate-600">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#00194b]"></span>
          <span>In Progress</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
          <span>Completed</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-amber-500"></span>
          <span>On Hold</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-red-500"></span>
          <span>Canceled</span>
        </div>
      </div>
    </div>
  );
}
