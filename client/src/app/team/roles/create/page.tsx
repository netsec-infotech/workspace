'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import CreateRoleView from '@/components/CreateRoleView';

export default function CreateRolePage() {
  const router = useRouter();

  const handleBack = () => {
    router.push('/team');
  };

  return (
    <>
      <Header
        title="Create Role"
        subtitle="Define a role with basic details to control what users can access in the system."
      />
      <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1720px] w-full mx-auto font-sans">
        <CreateRoleView
          onCancel={handleBack}
          onSuccess={() => {
            router.push('/team');
          }}
        />
      </main>
    </>
  );
}
