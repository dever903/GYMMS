'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Phone,
  MessageCircle,
  RefreshCw,
  IndianRupee,
  Pencil,
  ExternalLink,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatCurrency, formatDate } from '@/lib/format';
import { MemberSearchResult } from '@/types/dashboard';
import { StatusBadge } from '@/components/ui/Status';
import { Avatar } from '@/components/ui/Avatar';

interface GlobalMemberSearchProps {
  onQuickRenew?: (member: MemberSearchResult) => void;
  onQuickCollectDue?: (member: MemberSearchResult) => void;
}

export function GlobalMemberSearch({
  onQuickRenew,
  onQuickCollectDue,
}: GlobalMemberSearchProps) {
  const { user } = useAuth();
  const hidePhone = Boolean(user?.permissions?.restrictions?.hidePhone);
  const hideDues = Boolean(user?.permissions?.restrictions?.hideDues);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MemberSearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth < 640) {
          setMobileOpen(true);
        } else {
          inputRef.current?.focus();
          setOpen(true);
        }
      } else if (e.key === 'Escape') {
        setOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      mobileInputRef.current?.focus();
    }
  }, [mobileOpen]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await apiFetch<{ members: MemberSearchResult[] }>(
          `/dashboard/members/search?q=${encodeURIComponent(q)}`
        );
        setResults(res.members || []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query]);

  const getInitials = (name: string) =>
    name
      .split(' ')
      .slice(0, 2)
      .map((n) => n[0]?.toUpperCase() || '')
      .join('');

  const renderResults = (closeAll: () => void) => {
    if (loading) {
      return <div className="px-4 py-6 text-center text-sm text-[#8996AD]">Searching...</div>;
    }
    if (results.length === 0) {
      return (
        <div className="px-4 py-6 text-center text-sm text-[#8996AD]">
          No members match &ldquo;{query}&rdquo;
        </div>
      );
    }
    return (
      <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
        {results.map((m) => {
          const whatsappPhone = m.phone.replace(/\D/g, '');
          const dueAmt = Number(m.dueAmount ?? m.pendingDue ?? 0);
          return (
            <div
              key={m.id}
              className="p-3 hover:bg-[#151F35] dark:hover:bg-[#1B2942]/[0.04] transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <Link
                  href={`/members/${m.id}`}
                  onClick={closeAll}
                  className="flex items-center gap-3 min-w-0 flex-1"
                >
                  <Avatar name={m.fullName} src={m.photoUrl} sizeClass="h-9 w-9" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-[#CDB4DB] dark:text-[#F4F7FF]">
                        {m.fullName}
                      </span>
                      <StatusBadge status={m.status} />
                    </div>
                    <p className="truncate text-xs text-[#8996AD] dark:text-[#8996AD] tabular-nums">
                      {m.memberCode}{!hidePhone ? ` · ${m.phone}` : ''}
                      {m.planName ? ` · ${m.planName}` : ''}
                      {m.endDate ? ` (Ends ${formatDate(m.endDate)})` : ''}
                    </p>
                  </div>
                </Link>
                {!hideDues && dueAmt > 0 && (
                  <span className="shrink-0 text-xs font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                    Due {formatCurrency(dueAmt)}
                  </span>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pl-12">
                <Link
                  href={`/members/${m.id}`}
                  onClick={closeAll}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-2 py-1 text-xs font-medium text-[#CDB4DB] dark:text-[#F4F7FF] hover:bg-[#151F35]"
                >
                  <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                  <span>View profile</span>
                </Link>
                {onQuickRenew && (
                  <button
                    type="button"
                    onClick={() => {
                      closeAll();
                      onQuickRenew(m);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#ffc8dd] px-2 py-1 text-xs font-medium text-[#0A1020] hover:bg-[#ffc8dd]"
                  >
                    <RefreshCw className="h-3 w-3" strokeWidth={1.5} />
                    <span>Renew</span>
                  </button>
                )}
                {!hideDues && onQuickCollectDue && dueAmt > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      closeAll();
                      onQuickCollectDue(m);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-600 dark:text-amber-300"
                  >
                    <IndianRupee className="h-3 w-3" strokeWidth={1.5} />
                    <span>Collect due</span>
                  </button>
                )}
                <Link
                  href={`/members/${m.id}?edit=1`}
                  onClick={closeAll}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-2 py-1 text-xs font-medium text-[#CDB4DB] dark:text-[#F4F7FF]"
                >
                  <Pencil className="h-3 w-3" strokeWidth={1.5} />
                  <span>Edit</span>
                </Link>
                {!hidePhone && (
                  <>
                    <a
                      href={`tel:${m.phone}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-2 py-1 text-xs font-medium text-[#CDB4DB] dark:text-[#F4F7FF]"
                    >
                      <Phone className="h-3 w-3" strokeWidth={1.5} />
                      <span>Call</span>
                    </a>
                    <a
                      href={`https://wa.me/${whatsappPhone}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                    >
                      <MessageCircle className="h-3 w-3" strokeWidth={1.5} />
                      <span>WhatsApp</span>
                    </a>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Search members"
        className="sm:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] text-[#CDB4DB]"
      >
        <Search className="h-4 w-4" strokeWidth={1.5} />
      </button>

      {mobileOpen && (
        <div
          className="sm:hidden fixed inset-0 z-50 bg-[#0A1020]/90 backdrop-blur-sm p-3 pt-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="mx-auto w-full max-w-lg space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 h-4 w-4 text-[#8996AD]"
                  strokeWidth={1.5}
                />
                <input
                  ref={mobileInputRef}
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search phone (last 4+), name, or ID"
                  aria-label="Global member search"
                  className="w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] py-2.5 pl-9 pr-9 text-sm text-[#F4F7FF] placeholder:text-[#8996AD] focus:border-[#ffc8dd] focus:outline-none focus:ring-2 focus:ring-[#ffc8dd]/20"
                />
                {query.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setResults([]);
                      mobileInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 rounded p-1 text-[#8996AD] hover:text-[#F4F7FF]"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="shrink-0 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] px-3 py-2.5 text-xs font-medium text-[#CDB4DB] hover:text-[#F4F7FF]"
              >
                Close
              </button>
            </div>

            {query.trim().length > 0 && (
              <div className="max-h-[72dvh] overflow-y-auto rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] shadow-2xl">
                {renderResults(() => setMobileOpen(false))}
              </div>
            )}
          </div>
        </div>
      )}

      <div ref={containerRef} className="hidden sm:block relative w-full max-w-md">
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3 h-4 w-4 text-[#8996AD]"
            strokeWidth={1.5}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder="Search member by phone (last 4+), name, or ID"
            aria-label="Global member search"
            className="w-full rounded-xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#151F35] dark:bg-[#0A1020] py-2 pl-9 pr-16 text-sm text-[#CDB4DB] dark:text-[#F4F7FF] placeholder:text-[#8996AD] focus:border-[#ffc8dd] focus:bg-[#1B2942] dark:focus:bg-[#0A1020] focus:outline-none focus:ring-2 focus:ring-[#ffc8dd]/20"
          />
          {query.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-2.5 rounded p-0.5 text-[#8996AD] hover:text-[#CDB4DB] dark:hover:text-[#F4F7FF]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-2.5 hidden sm:inline-flex items-center rounded border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#151F35] px-1.5 py-0.5 font-mono text-[10px] text-[#8996AD]">
              Ctrl K
            </kbd>
          )}
        </div>

        {open && query.trim().length > 0 && (
          <div className="absolute left-0 right-0 top-full z-50 mt-2 min-w-[360px] max-h-[420px] overflow-y-auto rounded-2xl border border-[#CDB4DB]/[0.08] dark:border-[#CDB4DB]/[0.08] bg-[#1B2942] dark:bg-[#1B2942] shadow-xl">
            {renderResults(() => setOpen(false))}
          </div>
        )}
      </div>
    </>
  );
}
