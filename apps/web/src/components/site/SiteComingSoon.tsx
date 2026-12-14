import React from 'react';
import { Dumbbell } from 'lucide-react';

export function SiteComingSoon({ gymName }: { gymName?: string }) {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#0A1020] px-6 text-center text-[#CDB4DB]">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ffc8dd] text-[#0A1020]">
        <Dumbbell className="h-7 w-7" />
      </div>
      <h1 className="mt-5 r-step-3 font-bold tracking-tight">
        {gymName || 'Fitness Club'}
      </h1>
      <p className="mt-2 max-w-md r-step--1 text-[#8996AD]">
        Our new website is currently being prepared and will be live shortly.
      </p>
    </div>
  );
}
