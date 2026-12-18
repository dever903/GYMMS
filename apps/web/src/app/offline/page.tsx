'use client';

import { RefreshCw, WifiOff } from 'lucide-react';

export default function OfflinePage() {
  return (
    <main className="min-h-screen bg-[#0A1020] text-[#CDB4DB] flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm rounded-2xl bg-[#151F35] border border-[rgba(205,180,219,0.12)] p-7 text-center shadow-lg">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#1B2942] border border-[rgba(205,180,219,0.12)] text-[#F4A261]">
          <WifiOff className="h-6 w-6" aria-hidden="true" />
        </div>

        <h1 className="text-lg font-semibold tracking-tight text-[#CDB4DB]">
          You&apos;re offline
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#8996AD]">
          GYM OS needs an active connection to sync members, check-ins, and
          billing. Check your network and try again.
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F4A261] px-4 py-2.5 text-sm font-semibold text-[#0A1020] transition-transform active:scale-[0.98] hover:bg-[#f6b177]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </button>
      </div>
    </main>
  );
}
