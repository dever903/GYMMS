'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, ExternalLink, Lock, RefreshCw, Save } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { apiFetch, ApiError } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { AboutAdminEditor } from '@/components/site/AboutAdminEditor';

export default function AdminAboutPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [gymName, setGymName] = useState('ROYAL');
  const [gymSlug, setGymSlug] = useState('');
  const [assignedGymCode, setAssignedGymCode] = useState<string | null>(null);
  const [gymCodeInput, setGymCodeInput] = useState('');
  const [draft, setDraft] = useState<any>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ gymName: string; gymSlug: string; gymCode?: string | null; config: any }>(
        '/website/config'
      );
      setGymName(res.gymName || 'ROYAL');
      setGymSlug(res.gymSlug || '');
      setAssignedGymCode(res.gymCode ?? null);
      if (res.gymCode) setGymCodeInput(res.gymCode);
      const cfg = res.config?.draftConfig || res.config;
      setDraft(cfg);
      setIsLocked(Boolean(res.config?.isPublished && !res.config?.editUnlockedAfterPublish));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load About CMS configuration');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleSave = async (publishAfter = false) => {
    if (!draft) return;
    if (publishAfter && !/^\d{6}$/.test(gymCodeInput.trim())) {
      toast({
        title: '6-digit Gym Code required before publishing',
        description: 'Enter your assigned 6-digit Gym Code (or set it once permanently).',
        variant: 'error',
      });
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/website/draft', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      if (publishAfter) {
        setPublishing(true);
        await apiFetch('/website/publish', {
          method: 'POST',
          body: JSON.stringify({ gymCode: gymCodeInput.trim() }),
        });
        setAssignedGymCode(gymCodeInput.trim());
        toast({ title: 'About page published live!', variant: 'success' });
      } else {
        toast({ title: 'About page draft saved', variant: 'success' });
      }
    } catch (err) {
      toast({
        title: 'Save failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSaving(false);
      setPublishing(false);
    }
  };

  return (
    <AppShell
      title="About Page & Team CMS"
      subtitle="Upload 4:5 portraits, manage Founder & Trainers, edit story, stats, and transformations"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/15 bg-[#0A1020] px-2.5 py-1 text-xs">
            <Lock className="h-3 w-3 text-[#a64dff]" />
            <span className="text-[#8996AD]">6-Digit Code:</span>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              readOnly={Boolean(assignedGymCode)}
              value={gymCodeInput}
              onChange={(e) => setGymCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit"
              className="w-16 bg-transparent font-mono font-bold text-[#D1F568] focus:outline-none"
              title={assignedGymCode ? 'Lifetime locked 6-digit gym code' : 'Enter 6-digit code before publish'}
            />
          </div>
          {gymSlug && (
            <Link
              href={`/site/${gymSlug}/about`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/15 bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] hover:border-[#a64dff]"
            >
              <span>View Public About</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
          <button
            type="button"
            disabled={loading || saving || isLocked}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/15 bg-[#1B2942] px-3 py-1.5 text-xs font-semibold text-[#CDB4DB] disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving && !publishing ? 'Saving...' : 'Save Draft'}</span>
          </button>
          <button
            type="button"
            disabled={loading || saving || isLocked}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D1F568] px-3.5 py-1.5 text-xs font-bold text-[#0A1020] disabled:opacity-40"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{publishing ? 'Publishing...' : 'Save & Publish'}</span>
          </button>
        </div>
      }
    >
      <div className="mx-auto max-w-4xl rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-5">
        {loading && <p className="py-10 text-center text-sm text-[#8996AD]">Loading About CMS...</p>}
        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300 flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={loadConfig} className="inline-flex items-center gap-1 text-xs underline">
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        )}
        {!loading && !error && draft && (
          <AboutAdminEditor
            draft={draft}
            gymName={gymName}
            disabled={isLocked}
            updateDraft={(updater) => setDraft((prev: any) => (prev ? updater(prev) : prev))}
          />
        )}
      </div>
    </AppShell>
  );
}
