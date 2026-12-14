'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  action?: ToastAction;
}

interface ToastContextValue {
  toast: (opts: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (opts: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev, { ...opts, id }]);
      setTimeout(() => dismiss(id), 5500);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0"
      >
        {items.map((item) => {
          const Icon =
            item.variant === 'success'
              ? CheckCircle2
              : item.variant === 'error'
              ? AlertCircle
              : Info;
          const iconColor =
            item.variant === 'success'
              ? 'text-[#D1F568]'
              : item.variant === 'error'
              ? 'text-rose-400'
              : 'text-[#ffc8dd]';

          return (
            <div
              key={item.id}
              className="toast-enter relative overflow-hidden pointer-events-auto flex items-start gap-3 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-3.5 shadow-xl backdrop-blur-md"
            >
              <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${iconColor}`} strokeWidth={1.5} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[#CDB4DB]">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 text-xs text-[#8996AD]">{item.description}</p>
                )}
                {item.action && (
                  <button
                    type="button"
                    onClick={() => {
                      item.action?.onClick();
                      dismiss(item.id);
                    }}
                    className="key-press mt-1.5 text-xs font-medium text-[#D1F568] hover:underline"
                  >
                    {item.action.label}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="key-press text-[#8996AD] hover:text-[#CDB4DB] transition-colors"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
              <div className="toast-progress absolute bottom-0 left-0 right-0 h-0.5 bg-[#ffc8dd]/70" />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
