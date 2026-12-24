'use client';

import React from 'react';
import Link from 'next/link';
import { Globe, Shield, Cloud, FileText } from 'lucide-react';

interface DeadlineItem {
  id: number;
  title: string;
  milestone: string;
  dueDate: string;
  daysLeft: string;
  isUrgent?: boolean;
  type: string;
}

interface Props {
  deadlines?: DeadlineItem[];
}

const defaultDeadlines: DeadlineItem[] = [
  {
    id: 1,
    title: 'E-Commerce Website',
    milestone: 'Design Approval',
    dueDate: 'May 18, 2024',
    daysLeft: '2 days left',
    isUrgent: true,
    type: 'web',
  },
  {
    id: 2,
    title: 'Network Audit',
    milestone: 'Final Report',
    dueDate: 'May 20, 2024',
    daysLeft: '4 days left',
    isUrgent: false,
    type: 'security',
  },
  {
    id: 3,
    title: 'Cloud Migration',
    milestone: 'Server Setup',
    dueDate: 'May 25, 2024',
    daysLeft: '9 days left',
    isUrgent: false,
    type: 'cloud',
  },
  {
    id: 4,
    title: 'Security Policy',
    milestone: 'Client Review',
    dueDate: 'May 28, 2024',
    daysLeft: '12 days left',
    isUrgent: false,
    type: 'governance',
  },
];

export default function UpcomingDeadlines({ deadlines = defaultDeadlines }: Props) {
  const getIcon = (type: string) => {
    switch (type) {
      case 'web':
        return { icon: Globe, bg: 'bg-blue-100/70', color: 'text-blue-600' };
      case 'security':
        return { icon: Shield, bg: 'bg-purple-100/70', color: 'text-purple-600' };
      case 'cloud':
        return { icon: Cloud, bg: 'bg-amber-100/70', color: 'text-amber-600' };
      case 'governance':
      default:
        return { icon: FileText, bg: 'bg-red-100/70', color: 'text-red-600' };
    }
  };

  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col justify-between h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold text-slate-900">Upcoming Deadlines</h3>
        <Link
          href="/calendar"
          className="text-xs font-semibold text-[#0d52b9] hover:text-[#00194b] hover:underline"
        >
          View All
        </Link>
      </div>

      {/* List */}
      <div className="space-y-3">
        {deadlines.map((item) => {
          const { icon: Icon, bg, color } = getIcon(item.type);

          return (
            <div
              key={item.id}
              className="flex items-center justify-between p-1.5 rounded-xl hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${bg} ${color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-slate-900 truncate">{item.title}</h4>
                  <p className="text-[11px] text-slate-400 font-medium truncate">{item.milestone}</p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <p className="text-[11px] font-semibold text-slate-700">{item.dueDate}</p>
                <p
                  className={`text-[10px] font-bold ${
                    item.isUrgent ? 'text-red-500' : 'text-slate-400'
                  }`}
                >
                  {item.daysLeft}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
