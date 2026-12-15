import React from 'react';
import { Dumbbell, Wrench } from 'lucide-react';

export function SiteComingSoon({
  gymName,
  reason,
  maintenanceUntil,
  maintenanceMessage,
}: {
  gymName?: string;
  reason?: string;
  maintenanceUntil?: string | null;
  maintenanceMessage?: string | null;
}) {
  const isMaint = reason === 'MAINTENANCE';
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#0A1020] px-6 text-center text-[#CDB4DB]">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ffc8dd] text-[#0A1020]">
        {isMaint ? <Wrench className="h-7 w-7" /> : <Dumbbell className="h-7 w-7" />}
      </div>
      <h1 className="mt-5 r-step-3 font-bold tracking-tight">
        {gymName || 'Fitness Club'}
      </h1>
      <p className="mt-2 max-w-md r-step--1 text-[#8996AD]">
        {isMaint
          ? maintenanceMessage || 'Our website is currently under maintenance and will be back soon.'
          : 'Our new website is currently being prepared and will be live shortly.'}
      </p>
      {isMaint && maintenanceUntil && (
        <p className="mt-3 rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-3 py-1.5 text-xs text-[#D1F568]">
          Expected back: {new Date(maintenanceUntil).toLocaleString()}
        </p>
      )}
    </div>
  );
}
