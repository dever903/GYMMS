'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface PhotoPreviewModalProps {
  src: string | null;
  name: string;
  subtitle?: string;
  onClose: () => void;
}

export function PhotoPreviewModal({ src, name, subtitle, onClose }: PhotoPreviewModalProps) {
  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${name} photo preview`}
    >
      <div
        className="relative max-w-lg w-full rounded-2xl border border-[#CDB4DB]/[0.15] bg-[#151F35] p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-[#CDB4DB]">{name}</h3>
            {subtitle && <p className="truncate text-xs text-[#8996AD]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-1.5 text-[#CDB4DB] hover:bg-[#0A1020]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-hidden rounded-xl bg-[#0A1020] flex items-center justify-center max-h-[70vh]">
          <img
            src={src}
            alt={name}
            className="max-h-[70vh] w-auto object-contain"
          />
        </div>
      </div>
    </div>
  );
}
