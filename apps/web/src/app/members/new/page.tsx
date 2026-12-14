'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { AddMemberModal } from '@/components/members/AddMemberModal';

export default function NewMemberPage() {
  const router = useRouter();

  return (
    <AppShell title="New member admission" subtitle="Register a member, plan, and initial payment">
      <AddMemberModal
        open={true}
        onClose={() => router.push('/members')}
        onSuccess={() => {}}
      />
    </AppShell>
  );
}
