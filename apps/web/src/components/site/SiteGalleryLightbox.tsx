'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { PublicGalleryItem } from '@/lib/website-types';

export function SiteGalleryLightbox({ items }: { items: PublicGalleryItem[] }) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const categories = ['All', ...Array.from(new Set(items.map((i) => i.category || 'Floor')))];
  const visible = selectedCategory === 'All' ? items : items.filter((i) => (i.category || 'Floor') === selectedCategory);

  useEffect(() => {
    if (activeIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIndex(null);
      if (e.key === 'ArrowRight') setActiveIndex((i) => (i === null ? null : (i + 1) % visible.length));
      if (e.key === 'ArrowLeft') setActiveIndex((i) => (i === null ? null : (i - 1 + visible.length) % visible.length));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [activeIndex, visible.length]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || visible.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const dx = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (dx > 45) {
      setActiveIndex((i) => (i === null ? null : (i - 1 + visible.length) % visible.length));
    } else if (dx < -45) {
      setActiveIndex((i) => (i === null ? null : (i + 1) % visible.length));
    }
  };

  return (
    <div className="space-y-6">
      {categories.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setActiveIndex(null);
              }}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold border transition-colors"
              style={{
                borderRadius: 'var(--site-radius)',
                borderColor:
                  selectedCategory === cat
                    ? 'var(--site-primary)'
                    : 'color-mix(in srgb, var(--site-text) 16%, transparent)',
                backgroundColor: selectedCategory === cat ? 'var(--site-primary)' : 'transparent',
                color: selectedCategory === cat ? '#0A1020' : 'var(--site-text)',
              }}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="py-12 text-center text-sm" style={{ color: 'var(--site-muted)' }}>
          Gallery photos will appear here once added by the gym team.
        </p>
      ) : (
        <div className="r-grid-auto" style={{ '--grid-min': '250px', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
          {visible.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className="r-cq-card group relative flex flex-col w-full overflow-hidden border text-left"
              style={{
                borderRadius: 'var(--site-radius)',
                borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)',
              }}
            >
              <div className="aspect-[4/3] w-full overflow-hidden">
                <img
                  src={item.url}
                  alt={item.caption || 'Gym gallery'}
                  width={640}
                  height={480}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              {item.caption && (
                <div className="p-3.5 text-sm" style={{ color: 'var(--site-muted)' }}>
                  {item.caption}
                </div>
              )}
            </button>
          ))}
        </div>
      )}

      {activeIndex !== null && visible[activeIndex] && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/92 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
          onClick={() => setActiveIndex(null)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          role="dialog"
          aria-modal="true"
          aria-label={visible[activeIndex].caption || 'Gallery preview'}
        >
          <button
            type="button"
            onClick={() => setActiveIndex(null)}
            aria-label="Close lightbox"
            className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-10 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          {visible.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex((activeIndex - 1 + visible.length) % visible.length);
                }}
                aria-label="Previous image"
                className="hidden sm:flex absolute left-4 z-10 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex((activeIndex + 1) % visible.length);
                }}
                aria-label="Next image"
                className="hidden sm:flex absolute right-4 z-10 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}
          <div onClick={(e) => e.stopPropagation()} className="max-h-[90dvh] w-full max-w-4xl text-center space-y-3 overflow-y-auto">
            <img
              src={visible[activeIndex].url}
              alt={visible[activeIndex].caption || 'Gallery preview'}
              width={1200}
              height={800}
              className="max-h-[72dvh] w-full rounded-lg object-contain mx-auto"
            />
            {visible[activeIndex].caption && (
              <p className="text-sm text-white/85 mx-auto">{visible[activeIndex].caption}</p>
            )}
            {visible.length > 1 && (
              <div className="flex sm:hidden items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveIndex((activeIndex - 1 + visible.length) % visible.length)}
                  className="min-h-[44px] px-4 rounded-lg border border-white/20 text-sm text-white"
                >
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex((activeIndex + 1) % visible.length)}
                  className="min-h-[44px] px-4 rounded-lg border border-white/20 text-sm text-white"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
