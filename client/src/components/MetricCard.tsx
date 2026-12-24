'use client';

import React from 'react';
import NexusKpiCard, { NexusKpiVariant } from './NexusKpiCard';

interface MetricCardProps {
  title: string;
  value: number | string;
  trend: string;
  trendType?: 'positive' | 'negative' | 'neutral' | 'warning';
  icon: React.ComponentType<{ className?: string }>;
  iconBgColor?: string;
  iconColor?: string;
  sparklineColor?: string;
  sparklinePoints?: number[];
  href?: string;
  variant?: NexusKpiVariant;
  badgeLabel?: string;
  onClick?: () => void;
}

function inferVariant(title: string, trendType?: string, iconBgColor?: string): NexusKpiVariant {
  const t = String(title || '').toLowerCase();
  const bg = String(iconBgColor || '').toLowerCase();
  if (trendType === 'negative' || t.includes('alert') || t.includes('overdue') || t.includes('due') || bg.includes('red') || bg.includes('rose')) {
    return 'red';
  }
  if (trendType === 'warning' || t.includes('ticket') || t.includes('pending') || t.includes('active') || bg.includes('amber') || bg.includes('orange')) {
    return 'orange';
  }
  if (t.includes('client') || t.includes('completed') || t.includes('swap') || t.includes('revenue') || bg.includes('emerald') || bg.includes('green')) {
    return 'emerald';
  }
  if (t.includes('project') || t.includes('total') || bg.includes('indigo') || bg.includes('purple')) {
    return 'plum';
  }
  return 'blue';
}

export default function MetricCard({
  title,
  value,
  trend,
  trendType = 'positive',
  icon,
  iconBgColor,
  href = '#',
  variant,
  badgeLabel = 'Table',
  onClick,
}: MetricCardProps) {
  return (
    <NexusKpiCard
      label={title}
      value={value}
      subtitle={trend}
      icon={icon}
      variant={variant || inferVariant(title, trendType, iconBgColor)}
      badgeLabel={badgeLabel}
      href={href}
      onClick={onClick}
    />
  );
}
