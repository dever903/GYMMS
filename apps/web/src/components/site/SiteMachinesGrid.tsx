'use client';

import React, { useEffect, useState } from 'react';
import { Dumbbell, Maximize2, X } from 'lucide-react';
import { PublicMachineItem } from '@/lib/website-types';

export function SiteMachinesGrid({ machines }: { machines: PublicMachineItem[] }) {
  const [category, setCategory] = useState('All');
  const [muscle, setMuscle] = useState('All');
  const [zoomMachine, setZoomMachine] = useState<PublicMachineItem | null>(null);

  useEffect(() => {
    if (!zoomMachine) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomMachine(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomMachine]);

  const categories = ['All', ...Array.from(new Set(machines.map((m) => m.category)))];
  const muscles = ['All', ...Array.from(new Set(machines.map((m) => m.muscleGroup)))];

  const filtered = machines.filter((m) => {
    if (category !== 'All' && m.category !== category) return false;
    if (muscle !== 'All' && m.muscleGroup !== muscle) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold border transition-colors"
              style={{
                borderRadius: 'var(--site-radius)',
                borderColor:
                  category === c ? 'var(--site-primary)' : 'color-mix(in srgb, var(--site-text) 16%, transparent)',
                backgroundColor: category === c ? 'var(--site-primary)' : 'transparent',
                color: category === c ? '#0A1020' : 'var(--site-text)',
              }}
            >
              {c}
            </button>
          ))}
        </div>
        {muscles.length > 1 && (
          <select
            value={muscle}
            onChange={(e) => setMuscle(e.target.value)}
            aria-label="Filter by muscle group"
            className="min-h-[44px] w-full sm:w-auto px-3.5 py-2 text-base sm:text-sm border outline-none"
            style={{
              borderRadius: 'var(--site-radius)',
              borderColor: 'color-mix(in srgb, var(--site-text) 18%, transparent)',
              backgroundColor: 'var(--site-bg)',
              color: 'var(--site-text)',
            }}
          >
            {muscles.map((mg) => (
              <option key={mg} value={mg}>
                {mg === 'All' ? 'All muscle groups' : mg}
              </option>
            ))}
          </select>
        )}
      </div>

      {filtered.length === 0 ? (
        <p className="py-12 text-center text-sm" style={{ color: 'var(--site-muted)' }}>
          No equipment matches the selected filter.
        </p>
      ) : (
        <div className="r-grid-auto" style={{ '--grid-min': '260px', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
          {filtered.map((m) => (
            <article
              key={m.id}
              className="r-cq-card flex flex-col h-full overflow-hidden border transition-transform duration-300 hover:-translate-y-1"
              style={{
                borderRadius: 'var(--site-radius)',
                borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)',
                backgroundColor: 'color-mix(in srgb, var(--site-text) 3%, transparent)',
              }}
            >
              {m.image ? (
                <button
                  type="button"
                  onClick={() => setZoomMachine(m)}
                  className="group relative block aspect-[16/10] w-full overflow-hidden text-left"
                  aria-label={`View ${m.name} image`}
                >
                  <img
                    src={m.image}
                    alt={m.name}
                    width={640}
                    height={400}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span
                    className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium opacity-0 transition-opacity group-hover:opacity-100"
                    style={{ backgroundColor: 'rgba(10,16,32,0.82)', color: '#F1F5F9' }}
                  >
                    <Maximize2 className="h-3 w-3" />
                    View
                  </span>
                </button>
              ) : (
                <div
                  className="flex aspect-[16/10] w-full items-center justify-center"
                  style={{ backgroundColor: 'color-mix(in srgb, var(--site-primary) 10%, transparent)' }}
                >
                  <Dumbbell className="h-10 w-10 opacity-40" style={{ color: 'var(--site-primary)' }} />
                </div>
              )}
              <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                <div className="space-y-2">
                  <h3 className="r-step-1 font-bold tracking-tight" style={{ fontFamily: 'var(--site-font-heading)' }}>
                    {m.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wider">
                    <span
                      className="px-2 py-0.5 font-semibold"
                      style={{
                        borderRadius: 'var(--site-radius)',
                        backgroundColor: 'color-mix(in srgb, var(--site-primary) 16%, transparent)',
                        color: 'var(--site-primary)',
                      }}
                    >
                      {m.category}
                    </span>
                    <span
                      className="px-2 py-0.5 font-medium"
                      style={{
                        borderRadius: 'var(--site-radius)',
                        backgroundColor: 'color-mix(in srgb, var(--site-accent) 14%, transparent)',
                        color: 'var(--site-accent)',
                      }}
                    >
                      {m.muscleGroup}
                    </span>
                  </div>
                </div>
                {m.description && (
                  <p className="r-step--1 leading-relaxed" style={{ color: 'var(--site-muted)' }}>
                    {m.description}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {zoomMachine && (
        <div
          className="r-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setZoomMachine(null)}
          role="dialog"
          aria-modal="true"
          aria-label={zoomMachine.name}
        >
          <div
            className="r-modal-shell relative max-w-2xl w-full overflow-y-auto border p-4 sm:p-5 space-y-3"
            style={{
              borderRadius: 'var(--site-radius)',
              borderColor: 'color-mix(in srgb, var(--site-text) 20%, transparent)',
              backgroundColor: 'var(--site-bg)',
              color: 'var(--site-text)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomMachine(null)}
              aria-label="Close machine preview"
              className="ml-auto flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full"
              style={{ backgroundColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}
            >
              <X className="h-4 w-4" />
            </button>
            <img src={zoomMachine.image} alt={zoomMachine.name} width={960} height={600} className="max-h-[60dvh] w-full object-contain rounded" />
            <div>
              <h4 className="r-step-1 font-bold" style={{ fontFamily: 'var(--site-font-heading)' }}>
                {zoomMachine.name}
              </h4>
              <p className="text-sm mt-0.5" style={{ color: 'var(--site-accent)' }}>
                {zoomMachine.category} · {zoomMachine.muscleGroup}
              </p>
              {zoomMachine.description && (
                <p className="text-sm mt-2" style={{ color: 'var(--site-muted)' }}>
                  {zoomMachine.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
