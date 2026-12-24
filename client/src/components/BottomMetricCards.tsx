'use client';

import React from 'react';
import { IndianRupee, FileText, Users, Users2 } from 'lucide-react';
import NexusKpiCard from './NexusKpiCard';

interface BottomMetricsData {
  revenue?: {
    value: string;
    trend: string;
    bars: number[];
  };
  invoices?: {
    value: number;
    breakdown: string;
    bars: number[];
  };
  newClients?: {
    value: number;
    trend: string;
    bars: number[];
  };
  teamMembers?: {
    value: number;
    status: string;
  };
}

const defaultData: BottomMetricsData = {
  revenue: { value: '₹12,48,000', trend: '18% from last month', bars: [] },
  invoices: { value: 18, breakdown: '12 Paid | 4 Pending | 2 Overdue', bars: [] },
  newClients: { value: 6, trend: '50% from last month', bars: [] },
  teamMembers: { value: 8, status: '2 Online | 6 Offline' },
};

export default function BottomMetricCards({ data = defaultData }: { data?: BottomMetricsData }) {
  const rev = data.revenue || defaultData.revenue!;
  const inv = data.invoices || defaultData.invoices!;
  const cli = data.newClients || defaultData.newClients!;
  const tea = data.teamMembers || defaultData.teamMembers!;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
      <NexusKpiCard
        label="Revenue Overview"
        value={rev.value}
        subtitle={rev.trend}
        icon={IndianRupee}
        variant="emerald"
        badgeLabel="Table"
        href="/finance/reports"
      />
      <NexusKpiCard
        label="Invoices"
        value={inv.value}
        subtitle={inv.breakdown}
        icon={FileText}
        variant="plum"
        badgeLabel="Table"
        href="/invoices"
      />
      <NexusKpiCard
        label="New Clients"
        value={cli.value}
        subtitle={cli.trend}
        icon={Users}
        variant="blue"
        badgeLabel="Table"
        href="/clients"
      />
      <NexusKpiCard
        label="Team Members"
        value={tea.value}
        subtitle={tea.status}
        icon={Users2}
        variant="orange"
        badgeLabel="Table"
        href="/team"
      />
    </div>
  );
}
