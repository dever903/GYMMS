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
  const formattedUntil = (() => {
    if (!maintenanceUntil) return null;
    const d = new Date(maintenanceUntil);
    if (Number.isNaN(d.getTime())) return null;
    return (
      new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
      }).format(d) + ' IST'
    );
  })();

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#0A1020] px-6 text-center text-[#CDB4DB]">
      <div className="w-full max-w-md rounded-2xl border border-[#CDB4DB]/12 bg-[#151F35]/90 p-8 shadow-2xl space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ffc8dd] text-[#0A1020]">
          {isMaint ? <Wrench className="h-7 w-7" /> : <Dumbbell className="h-7 w-7" />}
        </div>
        {isMaint && (
          <span className="inline-block rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            Scheduled Maintenance
          </span>
        )}
        <h1 className="r-step-3 font-bold tracking-tight text-[#CDB4DB]">
          {gymName || 'Fitness Club'}
        </h1>
        <p className="r-step--1 leading-relaxed text-[#8996AD]">
          {isMaint
            ? maintenanceMessage?.trim() ||
              'We are currently performing scheduled upgrades to serve you better. Thank you for your patience.'
            : 'Our new website is currently being prepared and will be live shortly.'}
        </p>
        {isMaint && formattedUntil && (
          <div className="pt-1">
            <p className="inline-block rounded-xl border border-[#CDB4DB]/15 bg-[#0A1020] px-4 py-2 text-xs font-medium text-[#D1F568]">
              Expected back online: {formattedUntil}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
