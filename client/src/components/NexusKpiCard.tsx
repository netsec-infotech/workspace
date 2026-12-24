'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';

export type NexusKpiVariant = 'plum' | 'emerald' | 'blue' | 'red' | 'orange' | 'violet';

const VARIANT_BG: Record<NexusKpiVariant, string> = {
  plum: 'bg-[#2E1A47]',
  emerald: 'bg-[#10B981]',
  blue: 'bg-[#2563EB]',
  red: 'bg-[#DC2626]',
  orange: 'bg-[#F97316]',
  violet: 'bg-[#7157DB]',
};

export interface NexusKpiCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  variant?: NexusKpiVariant;
  badgeLabel?: string;
  onClick?: () => void;
  href?: string;
}

export default function NexusKpiCard({
  label,
  value,
  subtitle = '',
  icon: Icon,
  variant = 'plum',
  badgeLabel = 'Table',
  onClick,
  href,
}: NexusKpiCardProps) {
  const inner = (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-slate-300/90 hover:shadow-sm transition-all px-4 py-3.5 flex items-center gap-3.5 h-full group">
      {/* Left Solid Rounded Icon Box */}
      <div
        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-white shadow-xs ${VARIANT_BG[variant]}`}
      >
        <Icon className="w-5 h-5" />
      </div>

      {/* Right Content Stack */}
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-slate-500 truncate">
          {label}
        </p>
        <p className="text-[22px] font-extrabold text-[#101526] leading-tight tracking-tight mt-0.5 truncate">
          {value}
        </p>
        <div className="flex items-center justify-between gap-2 mt-1">
          <span className="text-[11px] font-medium text-slate-400 truncate">
            {subtitle}
          </span>
          {badgeLabel && (
            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-slate-100 group-hover:bg-slate-200/70 text-[10px] font-semibold text-slate-600 shrink-0 transition-colors">
              <ChevronDown className="w-2.5 h-2.5 text-slate-500" />
              <span>{badgeLabel}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );

  if (href && href !== '#') {
    return (
      <Link href={href} className="block h-full focus:outline-none">
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="block w-full h-full text-left focus:outline-none cursor-pointer">
        {inner}
      </button>
    );
  }

  return inner;
}
