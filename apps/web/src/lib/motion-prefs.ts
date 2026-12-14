'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

const PREFS_KEY = 'app:v1:prefs';

export type MotionScaleMode = 'normal' | 'calm' | 'off';

interface MotionPrefs {
  reduceAnimations: boolean;
}

function readMotionPrefs(): MotionPrefs {
  if (typeof window === 'undefined') return { reduceAnimations: false };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MotionPrefs>;
      return { reduceAnimations: Boolean(parsed.reduceAnimations) };
    }
    // Migrate legacy key if present
    const legacy = localStorage.getItem('gymos_reduce_motion');
    if (legacy === 'true' || legacy === '1') {
      const migrated = { reduceAnimations: true };
      localStorage.setItem(PREFS_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    // ignore storage errors
  }
  return { reduceAnimations: false };
}

export function useMotionPrefs() {
  const [reduceAnimations, setReduceAnimationsState] = useState(false);

  useEffect(() => {
    const initial = readMotionPrefs();
    setReduceAnimationsState(initial.reduceAnimations);
    document.documentElement.dataset.motion = initial.reduceAnimations ? 'off' : 'normal';
  }, []);

  const setReduceAnimations = useCallback((next: boolean) => {
    setReduceAnimationsState(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ reduceAnimations: next }));
    } catch {
      // ignore
    }
    document.documentElement.dataset.motion = next ? 'off' : 'normal';
  }, []);

  return {
    reduceAnimations,
    toggleReduceAnimations: () => setReduceAnimations(!reduceAnimations),
    setReduceAnimations,
  };
}

/**
 * Shared IntersectionObserver reveal hook.
 * Degrades to visible if IntersectionObserver is unavailable.
 */
export function useReveal(threshold = 0.15) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  return { ref, visible };
}

/**
 * Tracks vertical scroll progress (0..1) and whether page is scrolled past 8px.
 */
export function useScrollProgress() {
  const [progress, setProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrolled(y > 8);
      setProgress(Math.min(1, Math.max(0, y / max)));
    };
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        update();
      });
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  return { progress, scrolled };
}

/**
 * Sets --mx / --my CSS variables on hover for desktop spotlight cards.
 */
export function useSpotlight() {
  const onMouseMove = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  }, []);

  return { onMouseMove };
}

/**
 * Smooth View Transitions API wrapper with graceful no-op fallback.
 */
export function runWithViewTransition(fn: () => void) {
  if (typeof document !== 'undefined' && 'startViewTransition' in document) {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => void };
    if (typeof doc.startViewTransition === 'function') {
      doc.startViewTransition(fn);
      return;
    }
  }
  fn();
}
