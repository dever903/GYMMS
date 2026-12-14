import React from 'react';
import { LucideIcon } from 'lucide-react';

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`rounded-lg skeleton-shimmer ${className}`} aria-hidden="true" />;
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-6 py-12 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] text-[#8996AD]">
        <Icon className="h-5 w-5" strokeWidth={1.5} />
      </div>
      <h3 className="mt-4 text-sm font-medium text-[#CDB4DB]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[#8996AD]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

interface StatusBadgeProps {
  status: string;
}

const statusStyles: Record<string, string> = {
  ACTIVE: 'border-[#D1F568]/30 bg-[#D1F568]/10 text-[#D1F568]',
  PAID: 'border-[#D1F568]/30 bg-[#D1F568]/10 text-[#D1F568]',
  COMPLETED: 'border-[#D1F568]/30 bg-[#D1F568]/10 text-[#D1F568]',
  CONVERTED: 'border-[#D1F568]/30 bg-[#D1F568]/10 text-[#D1F568]',
  FROZEN: 'border-[#ffc8dd]/30 bg-[#ffc8dd]/15 text-[#ffc8dd]',
  NEW: 'border-[#ffc8dd]/30 bg-[#ffc8dd]/15 text-[#ffc8dd]',
  PARTIAL: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  PARTIALLY_PAID: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  ISSUED: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  PENDING: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  UNPAID: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  FOLLOW_UP: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  EXPIRING: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  EXPIRED: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  OVERDUE: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  CANCELLED: 'border-[#CDB4DB]/[0.12] bg-[#151F35] text-[#8996AD]',
  ARCHIVED: 'border-[#CDB4DB]/[0.12] bg-[#151F35] text-[#8996AD]',
  REFUNDED: 'border-[#CDB4DB]/[0.12] bg-[#151F35] text-[#8996AD]',
  INACTIVE: 'border-[#CDB4DB]/[0.12] bg-[#151F35] text-[#8996AD]',
  LOST: 'border-[#CDB4DB]/[0.12] bg-[#151F35] text-[#8996AD]',
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const key = (status || '').toUpperCase();
  const style = statusStyles[key] || 'border-[#CDB4DB]/[0.12] bg-[#151F35] text-[#0A1020]';
  const label = key
    ? key.charAt(0) + key.slice(1).toLowerCase().replace(/_/g, ' ')
    : 'Unknown';

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${style}`}
    >
      {label}
    </span>
  );
}
