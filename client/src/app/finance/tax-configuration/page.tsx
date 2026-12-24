'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import ConfigureTaxPage from '@/components/ConfigureTaxPage';

export default function FinanceTaxConfigRoutePage() {
  const router = useRouter();

  return (
    <>
      <Header
        title="Configure Tax"
        subtitle="Set up GST, tax rates, and other tax-related preferences for invoices and billing"
        breadcrumb="Configure Tax"
      />
      <main className="w-full">
        <ConfigureTaxPage onBack={() => router.push('/invoices')} />
      </main>
    </>
  );
}
