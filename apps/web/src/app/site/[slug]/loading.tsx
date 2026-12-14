import React from 'react';

export default function SiteLoading() {
  return (
    <div className="min-h-screen bg-[#0A1020] p-6">
      <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
        <div className="h-12 w-48 rounded-xl bg-[#1B2942]" />
        <div className="h-72 w-full rounded-2xl bg-[#1B2942]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="h-40 rounded-2xl bg-[#1B2942]" />
          <div className="h-40 rounded-2xl bg-[#1B2942]" />
          <div className="h-40 rounded-2xl bg-[#1B2942]" />
        </div>
      </div>
    </div>
  );
}
