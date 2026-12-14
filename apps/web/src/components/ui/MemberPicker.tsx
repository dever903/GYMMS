'use client';

import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Search, X } from 'lucide-react';

export interface MemberPickerOption {
  id: string;
  fullName: string;
  memberCode: string;
  phone?: string;
}

interface MemberPickerProps {
  members: MemberPickerOption[];
  value: string;
  onChange: (memberId: string) => void;
  placeholder?: string;
  className?: string;
}

export function MemberPicker({
  members,
  value,
  onChange,
  placeholder = 'Search by name, mobile, or ID...',
  className = '',
}: MemberPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(() => members.find((m) => m.id === value) || null, [members, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members.slice(0, 25);
    return members
      .filter(
        (m) =>
          m.fullName.toLowerCase().includes(q) ||
          m.memberCode.toLowerCase().includes(q) ||
          (m.phone || '').toLowerCase().includes(q)
      )
      .slice(0, 25);
  }, [members, query]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#8996AD]" />
        <input
          type="text"
          value={open ? query : selected ? `${selected.fullName} (${selected.memberCode})${selected.phone ? ` · ${selected.phone}` : ''}` : query}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full rounded-xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] pl-8 pr-8 py-2 text-sm text-[#CDB4DB] placeholder:text-[#8996AD] focus:border-[#ffc8dd] focus:outline-none"
        />
        {(value || query) && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setQuery('');
              setOpen(true);
            }}
            aria-label="Clear selected member"
            className="absolute right-2 rounded p-0.5 text-[#8996AD] hover:text-[#CDB4DB]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 max-h-56 overflow-y-auto rounded-xl border border-[#CDB4DB]/[0.1] bg-[#151F35] shadow-2xl">
          {filtered.length === 0 ? (
            <div className="px-3 py-3 text-xs text-[#8996AD]">
              No member matching &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onChange(m.id);
                  setQuery('');
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-[#1B2942] ${
                  m.id === value ? 'bg-[#ffc8dd]/20 text-[#ffc8dd]' : 'text-[#CDB4DB]'
                }`}
              >
                <span className="font-medium truncate">
                  {m.fullName} <span className="text-[#8996AD]">({m.memberCode})</span>
                </span>
                {m.phone && <span className="ml-2 shrink-0 text-[#8996AD] tabular-nums">{m.phone}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
