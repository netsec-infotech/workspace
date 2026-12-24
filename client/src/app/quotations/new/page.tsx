'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function NewQuotationPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/invoices?type=quotation&action=create');
  }, [router]);

  return (
    <div className="h-screen flex items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-3 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-xs font-semibold text-slate-500">Opening Create Commercial Quotation...</p>
      </div>
    </div>
  );
}
