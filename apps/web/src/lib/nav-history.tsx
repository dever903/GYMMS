'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

interface NavHistoryContextValue {
  canGoBack: boolean;
  goBack: () => void;
  pushUrl: (url: string) => void;
}

const NavHistoryContext = createContext<NavHistoryContextValue | undefined>(undefined);

export function NavHistoryProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [stack, setStack] = useState<string[]>([]);
  const ignoringNextPush = useRef(false);

  const recordCurrent = useCallback(() => {
    if (typeof window === 'undefined') return;
    const current = `${pathname}${window.location.search || ''}`;
    if (ignoringNextPush.current) {
      ignoringNextPush.current = false;
      return;
    }
    setStack((prev) => {
      if (prev[prev.length - 1] === current) return prev;
      return [...prev.slice(-29), current];
    });
  }, [pathname]);

  useEffect(() => {
    recordCurrent();
  }, [recordCurrent]);

  const pushUrl = useCallback(
    (url: string) => {
      setStack((prev) => {
        if (prev[prev.length - 1] === url) return prev;
        return [...prev.slice(-29), url];
      });
      router.push(url);
    },
    [router]
  );

  const goBack = useCallback(() => {
    setStack((prev) => {
      if (prev.length <= 1) {
        router.push('/dashboard');
        return ['/dashboard'];
      }
      const nextStack = prev.slice(0, -1);
      const target = nextStack[nextStack.length - 1] || '/dashboard';
      ignoringNextPush.current = true;
      router.push(target);
      return nextStack;
    });
  }, [router]);

  return (
    <NavHistoryContext.Provider value={{ canGoBack: stack.length > 1, goBack, pushUrl }}>
      {children}
    </NavHistoryContext.Provider>
  );
}

export function useNavHistory() {
  const ctx = useContext(NavHistoryContext);
  if (!ctx) throw new Error('useNavHistory must be used inside NavHistoryProvider');
  return ctx;
}
