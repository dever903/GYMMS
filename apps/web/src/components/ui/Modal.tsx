'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl';
}

const widthMap = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidth = 'lg',
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="r-modal-backdrop modal-backdrop-fade fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1020]/75 backdrop-blur-md">
      <div
        className={`r-modal-shell modal-scale-in edge-light flex flex-col w-full ${widthMap[maxWidth]} rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] text-[#CDB4DB] shadow-2xl overflow-hidden`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#CDB4DB]/[0.08] px-5 sm:px-6 py-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-medium text-[#CDB4DB]">{title}</h2>
            {description && (
              <p className="mt-0.5 text-sm text-[#8996AD]">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="key-press flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg p-2 text-[#8996AD] hover:bg-[#CDB4DB]/[0.06] hover:text-[#CDB4DB] transition-colors"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
        <div className="flex-1 max-h-[75dvh] overflow-y-auto px-5 sm:px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="sm">
      <p className="text-sm text-[#8996AD]">{description}</p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] px-4 py-2 text-sm font-medium text-[#CDB4DB] hover:bg-[#CDB4DB]/[0.06] transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${
            destructive
              ? 'bg-rose-600 text-[#CDB4DB] hover:bg-rose-700'
              : 'bg-[#ffc8dd] text-[#0A1020] hover:bg-[#ffc8dd]'
          }`}
        >
          {loading ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
