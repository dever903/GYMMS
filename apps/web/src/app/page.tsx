'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, getHomeRouteForRole } from '@/lib/auth-context';

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (user) {
      router.replace(getHomeRouteForRole(user.role));
    } else {
      router.replace('/login');
    }
  }, [user, loading, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0A1020]">
      <div className="text-sm text-[#8996AD]">Loading workspace...</div>
    </div>
  );
}
