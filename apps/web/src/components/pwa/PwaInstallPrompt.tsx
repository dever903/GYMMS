'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Download, ExternalLink, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { useMotionPrefs } from '@/lib/motion-prefs';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type PromptMode = 'chromium' | 'ios-safari' | 'ios-inapp' | 'android-manual' | null;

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
  const [installing, setInstalling] = useState(false);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const installingRef = useRef(false);
  const prefersReduced = useReducedMotion();
  const { reduceAnimations } = useMotionPrefs();
  const shouldReduce = Boolean(prefersReduced || reduceAnimations);

  const dismiss = React.useCallback(() => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    setMode(null);
    deferredPromptRef.current = null;
  }, []);

  const handleInstallClick = React.useCallback(async () => {
    const promptEvent = deferredPromptRef.current;
    if (!promptEvent || installingRef.current) return;
    installingRef.current = true;
    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setMode(null);
      } else {
        dismiss();
      }
      deferredPromptRef.current = null;
    } catch {
      dismiss();
    } finally {
      installingRef.current = false;
      setInstalling(false);
    }
  }, [dismiss]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // SW registration failed silently
      });
    }

    if (isStandaloneMode()) {
      return;
    }

    const iosState = detectIosState();
    if (iosState && !isDismissedRecently()) {
      setMode(iosState);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      if (isStandaloneMode()) return;
      deferredPromptRef.current = e as BeforeInstallPromptEvent;
      if (!isDismissedRecently()) {
        setMode('chromium');
      }
    };

    const onAppInstalled = () => {
      deferredPromptRef.current = null;
      setMode(null);
    };

    const onOpenInstall = () => {
      if (isStandaloneMode()) return;
      if (deferredPromptRef.current) {
        void handleInstallClick();
        return;
      }
      const currentIos = detectIosState();
      if (currentIos) {
        setMode(currentIos);
        return;
      }
      setMode('android-manual');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener('gymos:open-install', onOpenInstall);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener('gymos:open-install', onOpenInstall);
    };
  }, [handleInstallClick]);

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
                        : mode === 'android-manual'
                          ? 'Install from Chrome or Edge menu'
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
            {mode === 'android-manual' && (
              <div className="mt-3 space-y-2 rounded-xl border border-[#CDB4DB]/[0.1] bg-[#1B2942] p-3 text-xs text-[#CDB4DB]">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#151F35] text-[#ffc8dd]">
                    <MoreVertical className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </span>
                  <span>
                    1. Tap the <strong className="font-semibold text-white">More menu (⋮)</strong> in Chrome or Edge
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#151F35] text-[#D1F568]">
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </span>
                  <span>
                    2. Tap <strong className="font-semibold text-white">Install app</strong> or <strong className="font-semibold text-white">Add to Home screen</strong>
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

export interface InstallAppButtonProps {
  variant?: 'compact' | 'full';
  className?: string;
}

export function InstallAppButton({ variant = 'compact', className = '' }: InstallAppButtonProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isStandaloneMode()) return;
    setVisible(true);

    const onAppInstalled = () => setVisible(false);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => window.removeEventListener('appinstalled', onAppInstalled);
  }, []);

  if (!visible) return null;

  const handleClick = () => {
    window.dispatchEvent(new CustomEvent('gymos:open-install'));
  };

  if (variant === 'full') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#CDB4DB]/[0.14] bg-[#151F35] px-4 py-2.5 text-sm font-medium text-[#CDB4DB] hover:border-[#ffc8dd]/40 hover:bg-[#1B2942] hover:text-white active:scale-[0.98] transition-all ${className}`}
      >
        <Download className="h-4 w-4 text-[#ffc8dd] shrink-0" strokeWidth={1.75} />
        <span>Install GYM OS App</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Install GYM OS App"
      title="Install GYM OS App"
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.12] bg-[#1B2942] px-2.5 py-1.5 text-xs font-medium text-[#CDB4DB] hover:border-[#ffc8dd]/40 hover:text-white active:scale-[0.98] transition-all whitespace-nowrap ${className}`}
    >
      <Download className="h-3.5 w-3.5 text-[#ffc8dd] shrink-0" strokeWidth={1.75} />
      <span>
        Install<span className="hidden sm:inline"> App</span>
      </span>
    </button>
  );
}
