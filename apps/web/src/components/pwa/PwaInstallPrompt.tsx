'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Download, ExternalLink, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { useMotionPrefs } from '@/lib/motion-prefs';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type PromptMode = 'chromium' | 'ios-safari' | 'ios-inapp' | null;

const DISMISS_KEY = 'gymos_pwa_dismissed_at';
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

function isDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < COOLDOWN_MS;
  } catch {
    return false;
  }
}

function detectIosState(): 'ios-safari' | 'ios-inapp' | null {
  if (typeof window === 'undefined') return null;
  const ua = window.navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  if (!isIos) return null;

  const isInApp = /WhatsApp|Instagram|FBAN|FBAV|Line|Snapchat/i.test(ua);
  return isInApp ? 'ios-inapp' : 'ios-safari';
}

export function PwaInstallPrompt() {
  const [mode, setMode] = useState<PromptMode>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);
  const prefersReduced = useReducedMotion();
  const { reduceAnimations } = useMotionPrefs();
  const shouldReduce = Boolean(prefersReduced || reduceAnimations);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // SW registration failed silently
      });
    }

    if (isStandaloneMode() || isDismissedRecently()) {
      return;
    }

    const iosState = detectIosState();
    if (iosState) {
      setMode(iosState);
      return;
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      if (isStandaloneMode() || isDismissedRecently()) return;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setMode('chromium');
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setMode(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    setMode(null);
    setDeferredPrompt(null);
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setMode(null);
      } else {
        dismiss();
      }
      setDeferredPrompt(null);
    } catch {
      dismiss();
    } finally {
      setInstalling(false);
    }
  };

  return (
    <AnimatePresence>
      {mode && (
        <motion.aside
          role="dialog"
          aria-label="Install GYM OS App"
          initial={shouldReduce ? { opacity: 1 } : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={shouldReduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
          transition={
            shouldReduce
              ? { duration: 0 }
              : { type: 'spring', stiffness: 360, damping: 30 }
          }
          className="fixed bottom-20 inset-x-3 z-50 md:bottom-5 md:left-auto md:right-5 md:w-[360px] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="rounded-2xl border border-[#CDB4DB]/[0.14] bg-[#151F35] p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1B2942] border border-[#CDB4DB]/[0.12] text-[#ffc8dd]">
                  <Smartphone className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#CDB4DB] truncate">
                    Install GYM OS
                  </p>
                  <p className="text-xs text-[#8996AD]">
                    {mode === 'chromium'
                      ? 'Fast, full-screen access from your home screen'
                      : mode === 'ios-inapp'
                        ? 'Open in Safari to install on iOS'
                        : 'Add to your iPhone or iPad home screen'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismiss}
                aria-label="Dismiss install prompt"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8996AD] hover:bg-[#1B2942] hover:text-[#CDB4DB] transition-colors"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {mode === 'chromium' && (
              <div className="mt-3.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  disabled={installing}
                  className="key-press inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#ffc8dd] px-3.5 py-2.5 text-xs font-semibold text-[#0A1020] hover:opacity-95 disabled:opacity-60 transition-opacity"
                >
                  <Download className="h-4 w-4" strokeWidth={1.75} />
                  <span>{installing ? 'Installing...' : 'Install App'}</span>
                </button>
                <button
                  type="button"
                  onClick={dismiss}
                  className="rounded-xl border border-[#CDB4DB]/[0.12] bg-[#1B2942] px-3.5 py-2.5 text-xs font-medium text-[#CDB4DB] hover:bg-[#1B2942]/80 transition-colors"
                >
                  Not now
                </button>
              </div>
            )}

            {mode === 'ios-inapp' && (
              <div className="mt-3 rounded-xl border border-[#CDB4DB]/[0.1] bg-[#1B2942] px-3 py-2.5 text-xs text-[#CDB4DB]">
                <div className="flex items-center gap-2 font-medium text-[#D1F568]">
                  <ExternalLink className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>Tap Safari / ... &rarr; Open in Safari</span>
                </div>
                <p className="mt-1 text-[11px] text-[#8996AD]">
                  In-app browsers cannot install home screen apps. Open this page in Safari first.
                </p>
              </div>
            )}

            {mode === 'ios-safari' && (
              <div className="mt-3 space-y-2 rounded-xl border border-[#CDB4DB]/[0.1] bg-[#1B2942] p-3 text-xs text-[#CDB4DB]">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#151F35] text-[#ffc8dd]">
                    <Share className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </span>
                  <span>
                    1. Tap the <strong className="font-semibold text-white">Share</strong> button in Safari&apos;s toolbar
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#151F35] text-[#D1F568]">
                    <PlusSquare className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </span>
                  <span>
                    2. Scroll and tap <strong className="font-semibold text-white">Add to Home Screen</strong>
                  </span>
                </div>
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
