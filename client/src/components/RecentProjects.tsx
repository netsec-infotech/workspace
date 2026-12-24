'use client';

import React from 'react';
import Link from 'next/link';
import { Globe, Shield, Cloud, Server, MoreVertical } from 'lucide-react';

interface Project {
  id: number;
  title: string;
  category: string;
  status: string;
}

interface Props {
  projects: Project[];
}

export default function RecentProjects({ projects }: Props) {
  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Web Development':
        return {
          icon: Globe,
          bg: 'bg-blue-100/70',
          color: 'text-blue-600',
        };
      case 'Cyber Security':
        return {
          icon: Shield,
          bg: 'bg-purple-100/70',
          color: 'text-purple-600',
        };
      case 'Cloud Services':
        return {
          icon: Cloud,
          bg: 'bg-amber-100/70',
          color: 'text-amber-600',
        };
      case 'Network Solutions':
      default:
        return {
          icon: Server,
          bg: 'bg-indigo-100/70',
          color: 'text-indigo-600',
        };
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-50 text-emerald-600 border border-emerald-200/60';
      case 'In Progress':
        return 'bg-blue-50 text-blue-600 border border-blue-200/60';
      case 'Pending':
        return 'bg-amber-50 text-amber-600 border border-amber-200/60';
      default:
        return 'bg-slate-50 text-slate-600 border border-slate-200';
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-bold text-slate-900">Recent Projects</h3>
        <Link
          href="/projects"
          className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
        >
          View All
        </Link>
      </div>

      {/* Projects List */}
      <div className="space-y-3.5">
        {projects.slice(0, 4).map((project) => {
          const { icon: Icon, bg, color } = getCategoryIcon(project.category);

          return (
            <div
              key={project.id || project.title}
              className="flex items-center justify-between p-1.5 rounded-xl hover:bg-slate-50/70 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${bg} ${color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-slate-900 truncate">
                    {project.title}
                  </h4>
                  <p className="text-xs text-slate-400 font-medium truncate">
                    {project.category}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className={`px-2.5 py-1 text-[11px] font-semibold rounded-full ${getStatusBadge(project.status)}`}>
                  {project.status}
                </span>
                <button className="text-slate-300 hover:text-slate-600 p-1 rounded-lg">
                  <MoreVertical className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
