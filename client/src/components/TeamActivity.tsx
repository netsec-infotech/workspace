'use client';

import React from 'react';
import Link from 'next/link';

interface TeamMember {
  id: number;
  name: string;
  avatar?: string;
  recent_activity: string;
  activity_time: string;
  dot_color?: string;
}

interface Props {
  activities: TeamMember[];
}

export default function TeamActivity({ activities }: Props) {
  const getDotClass = (color?: string) => {
    switch (color) {
      case 'green':
        return 'bg-emerald-500 ring-2 ring-emerald-100';
      case 'blue':
        return 'bg-blue-500 ring-2 ring-blue-100';
      case 'purple':
        return 'bg-purple-500 ring-2 ring-purple-100';
      case 'pink':
        return 'bg-pink-500 ring-2 ring-pink-100';
      default:
        return 'bg-emerald-500 ring-2 ring-emerald-100';
    }
  };

  const getAvatarBg = (name: string) => {
    if (name.includes('Rahul')) return 'bg-blue-600 text-white';
    if (name.includes('Priya')) return 'bg-slate-700 text-white';
    if (name.includes('Amit')) return 'bg-slate-800 text-white';
    if (name.includes('Sneha')) return 'bg-pink-500 text-white';
    return 'bg-blue-500 text-white';
  };

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-bold text-slate-900">Team Activity</h3>
        <Link
          href="/team"
          className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
        >
          View All
        </Link>
      </div>

      {/* Activity List */}
      <div className="space-y-3.5">
        {activities.slice(0, 4).map((member) => {
          return (
            <div
              key={member.id || member.name}
              className="flex items-center justify-between p-1.5 rounded-xl hover:bg-slate-50/70 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-xs ${getAvatarBg(
                    member.name
                  )}`}
                >
                  {member.name.charAt(0)}
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-slate-900 truncate">
                    {member.name}
                  </h4>
                  <p className="text-xs text-slate-500 font-normal truncate">
                    {member.recent_activity}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className={`w-2 h-2 rounded-full ${getDotClass(member.dot_color)}`} />
                <span className="text-xs text-slate-400 font-normal w-12 text-right">
                  {member.activity_time}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
