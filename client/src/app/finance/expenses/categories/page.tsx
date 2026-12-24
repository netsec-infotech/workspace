'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function ExpenseCategoriesRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/finance/expenses?tab=categories');
  }, [router]);

  return (
    <div className="min-h-[400px] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-semibold text-slate-500">Opening Expense Categories...</span>
      </div>
    </div>
  );
}
