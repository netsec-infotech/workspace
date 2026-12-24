'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle, ShieldAlert, AlertCircle, Info } from 'lucide-react';

interface AlertItem {
  id: number;
  title: string;
  target: string;
  severity: string;
  time_ago: string;
}

interface Props {
  alerts: AlertItem[];
}

export default function RecentAlerts({ alerts }: Props) {
  const getSeverityStyle = (severity: string, index: number) => {
    switch (severity.toLowerCase()) {
      case 'high':
        return {
          icon: AlertTriangle,
          iconBg: 'bg-red-50 text-red-500',
          badge: 'bg-red-50 text-red-600 border border-red-200/60',
        };
      case 'medium':
        return {
          icon: index % 2 === 0 ? ShieldAlert : AlertCircle,
          iconBg: 'bg-amber-50 text-amber-500',
          badge: 'bg-amber-50 text-amber-600 border border-amber-200/60',
        };
      case 'low':
      default:
        return {
          icon: Info,
          iconBg: 'bg-blue-50 text-blue-500',
          badge: 'bg-blue-50 text-blue-600 border border-blue-200/60',
        };
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-bold text-slate-900">Recent Security Alerts</h3>
        <Link
          href="/security-alerts"
          className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
        >
          View All
        </Link>
      </div>

      {/* Alerts List */}
      <div className="space-y-3.5">
        {alerts.slice(0, 4).map((alert, idx) => {
          const { icon: Icon, iconBg, badge } = getSeverityStyle(alert.severity, idx);

          return (
            <div
              key={alert.id || alert.title}
              className="flex items-center justify-between p-1.5 rounded-xl hover:bg-slate-50/70 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-slate-900 truncate">
                    {alert.title}
                  </h4>
                  <p className="text-xs text-slate-400 font-medium truncate">
                    {alert.target}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className={`px-2.5 py-1 text-[11px] font-semibold rounded-full ${badge}`}>
                  {alert.severity}
                </span>
                <span className="text-xs text-slate-400 font-normal w-12 text-right">
                  {alert.time_ago}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
