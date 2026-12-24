'use client';

import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

interface StatusItem {
  name: string;
  count: number;
  percentage: number;
  color: string;
}

interface Props {
  data?: StatusItem[];
  total?: number;
}

const defaultData: StatusItem[] = [
  { name: 'In Progress', count: 12, percentage: 42.9, color: '#2563eb' },
  { name: 'Completed', count: 10, percentage: 35.7, color: '#10b981' },
  { name: 'On Hold', count: 3, percentage: 10.7, color: '#f59e0b' },
  { name: 'Canceled', count: 3, percentage: 10.7, color: '#ef4444' },
];

export default function ProjectStatusOverview({ data = defaultData, total = 28 }: Props) {
  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col justify-between h-full">
      <h3 className="text-sm font-bold text-slate-900 mb-2">Project Status Overview</h3>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 my-auto">
        {/* Donut Chart with Center Text */}
        <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Tooltip
                formatter={(val: any, name: any) => [`${val}%`, name]}
                contentStyle={{
                  borderRadius: '12px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                  border: 'none',
                  fontSize: '11px',
                }}
              />
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={46}
                outerRadius={68}
                paddingAngle={3}
                dataKey="percentage"
                stroke="none"
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>

          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-xl font-black text-slate-900 leading-tight">{total}</span>
            <span className="text-[10px] font-medium text-slate-400">Projects</span>
          </div>
        </div>

        {/* Legend */}
        <div className="flex-1 w-full space-y-2">
          {data.map((item) => (
            <div key={item.name} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="font-medium text-slate-600">{item.name}</span>
              </div>
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                <span>{item.count}</span>
                <span className="text-slate-400 text-[11px] font-normal">({item.percentage}%)</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
