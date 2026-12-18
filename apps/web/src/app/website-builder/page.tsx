'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  Globe,
  Lock,
  Monitor,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ArrowLeft } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/Modal';
import { EmptyState, Skeleton } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { apiFetch, ApiError } from '@/lib/api';
import { AboutAdminEditor } from '@/components/site/AboutAdminEditor';
import { safeHttpUrl } from '@/components/site/LuxurySiteFooter';
import { LOGO_ASPECT_OPTIONS, PhotoUploadCropper } from '@/components/site/PhotoUploadCropper';
import {
  FONT_PAIR_MAP,
  HeroElementKey,
  HeroElementTransform,
  HeroStickerItem,
  HeroStickerKind,
  PublicMachineItem,
  SiteData,
  WebsitePageKey,
  WebsiteTheme,
} from '@/lib/website-types';
import { getTemplateEntry, TEMPLATE_REGISTRY } from '@/templates/registry';

type BuilderStep =
  | 'template'
  | 'theme'
  | 'home'
  | 'machines'
  | 'gallery'
  | 'about'
  | 'contact'
  | 'seo'
  | 'publish';

const STEPS: Array<{ key: BuilderStep; label: string }> = [
  { key: 'template', label: '1. Template' },
  { key: 'theme', label: '2. Colors & Fonts' },
  { key: 'home', label: '3. Home Content' },
  { key: 'machines', label: '4. Machines' },
  { key: 'gallery', label: '5. Gallery' },
  { key: 'about', label: '6. About & Stories' },
  { key: 'contact', label: '7. Contact & Timings' },
  { key: 'seo', label: '8. SEO & Domain' },
  { key: 'publish', label: '9. Publish' },
];

const COLOR_PALETTES: Array<{ name: string; mode: 'dark' | 'light'; theme: Partial<WebsiteTheme> }> = [
  // Dark Mode Palettes (Default)
  { name: 'Electric Purple (Dark)', mode: 'dark', theme: { mode: 'dark', primaryColor: '#a64dff', accentColor: '#D1F568', bgColor: '#0b0b0d', textColor: '#F4F3F8', mutedColor: '#A1A0B0' } },
  { name: 'Midnight Sky (Dark)', mode: 'dark', theme: { mode: 'dark', primaryColor: '#0066FF', accentColor: '#FFD000', bgColor: '#050B18', textColor: '#F1F5F9', mutedColor: '#94A3B8' } },
  { name: 'Deep Sea Blue (Dark)', mode: 'dark', theme: { mode: 'dark', primaryColor: '#38BDF8', accentColor: '#94A3B8', bgColor: '#061529', textColor: '#F8FAFC', mutedColor: '#9FB3C8' } },
  { name: 'Fiery Ocean (Dark)', mode: 'dark', theme: { mode: 'dark', primaryColor: '#E11D48', accentColor: '#FACC15', bgColor: '#0B1320', textColor: '#FAF5EE', mutedColor: '#A8B5C4' } },
  { name: 'Luxury Gold (Dark)', mode: 'dark', theme: { mode: 'dark', primaryColor: '#D4AF37', accentColor: '#F5E6B3', bgColor: '#09090B', textColor: '#F4F1EA', mutedColor: '#A1A1AA' } },
  { name: 'Crimson Dark', mode: 'dark', theme: { mode: 'dark', primaryColor: '#E11D48', accentColor: '#D1F568', bgColor: '#0B0F17', textColor: '#F1F5F9', mutedColor: '#94A3B8' } },
  { name: 'Vibrant Blast (Dark)', mode: 'dark', theme: { mode: 'dark', primaryColor: '#F43F5E', accentColor: '#F59E0B', bgColor: '#0C0A14', textColor: '#F8FAFC', mutedColor: '#A1A1B5' } },
  // Light Mode Palettes (WCAG AA High-Contrast)
  { name: 'Clean Crisp (Light)', mode: 'light', theme: { mode: 'light', primaryColor: '#2563EB', accentColor: '#059669', bgColor: '#F8FAFC', textColor: '#0F172A', mutedColor: '#475569' } },
  { name: 'Ocean Breeze (Light)', mode: 'light', theme: { mode: 'light', primaryColor: '#0D5C63', accentColor: '#D97706', bgColor: '#F4EFEA', textColor: '#10253A', mutedColor: '#4A5D70' } },
  { name: 'Coastal Blues (Light)', mode: 'light', theme: { mode: 'light', primaryColor: '#0369A1', accentColor: '#0F766E', bgColor: '#F0F7FB', textColor: '#0A2540', mutedColor: '#476582' } },
  { name: 'Sky Blue Freshness (Light)', mode: 'light', theme: { mode: 'light', primaryColor: '#0369A1', accentColor: '#4D7C0F', bgColor: '#F3F8FC', textColor: '#0F172A', mutedColor: '#475569' } },
  { name: 'Meadow Green (Light)', mode: 'light', theme: { mode: 'light', primaryColor: '#15803D', accentColor: '#0E7490', bgColor: '#F4F9F4', textColor: '#0F291E', mutedColor: '#476356' } },
  { name: 'Royal Purple (Light)', mode: 'light', theme: { mode: 'light', primaryColor: '#7E22CE', accentColor: '#0284C7', bgColor: '#FAF8FF', textColor: '#1E1B2E', mutedColor: '#5B5570' } },
  { name: 'Warm Sand (Light)', mode: 'light', theme: { mode: 'light', primaryColor: '#B45309', accentColor: '#0F766E', bgColor: '#FAF8F5', textColor: '#1C1917', mutedColor: '#57534E' } },
];

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function luminance([r, g, b]: [number, number, number]): number {
  const conv = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * conv(r) + 0.7152 * conv(g) + 0.0722 * conv(b);
}

function contrastRatio(fg: string, bg: string): number {
  const c1 = hexToRgb(fg);
  const c2 = hexToRgb(bg);
  if (!c1 || !c2) return 7;
  const l1 = luminance(c1);
  const l2 = luminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function compressImage(file: File, maxW = 1920): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') return reject(new Error('Invalid image'));
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const scale = Math.min(1, maxW / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(reader.result as string);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/webp', 0.92));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function WebsiteBuilderPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [featureDisabled, setFeatureDisabled] = useState(false);
  const [step, setStep] = useState<BuilderStep>('template');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [autoFitDevice, setAutoFitDevice] = useState(true);
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');
  const [previewPage, setPreviewPage] = useState<WebsitePageKey>('home');
  const [fullPreviewOpen, setFullPreviewOpen] = useState(false);

  // Automatically adapt studio preview & controls to the user's current screen width
  useEffect(() => {
    if (!autoFitDevice || typeof window === 'undefined') return;
    const syncDevice = () => {
      const w = window.innerWidth;
      setPreviewDevice(w < 640 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop');
    };
    syncDevice();
    window.addEventListener('resize', syncDevice, { passive: true });
    return () => window.removeEventListener('resize', syncDevice);
  }, [autoFitDevice]);

  const [gymSlug, setGymSlug] = useState('');
  const [gymName, setGymName] = useState('');
  const [assignedGymCode, setAssignedGymCode] = useState<string | null>(null);
  const [publishGymCode, setPublishGymCode] = useState('');
  const [isPublished, setIsPublished] = useState(false);
  const [editUnlockedAfterPublish, setEditUnlockedAfterPublish] = useState(false);
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [customDomain, setCustomDomain] = useState('');
  const [domainVerified, setDomainVerified] = useState(false);

  const [draft, setDraft] = useState<any>(null);
  const [undoDraft, setUndoDraft] = useState<any>(null);
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const draftVersionRef = useRef(0);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const isTemplateLocked = isPublished && !editUnlockedAfterPublish;
  const isLocked = false; // Content editing & Republish stay open; only template switching locks unless Super Admin allows

  const [selectedElement, setSelectedElement] = useState<HeroElementKey>('headline');
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [quickEditArea, setQuickEditArea] = useState<string | null>(null);
  const [websiteFeatures, setWebsiteFeatures] = useState<Record<string, boolean>>({});

  const isWbEnabled = (key: string) => websiteFeatures[key] !== false;

  const handleAddSticker = (kind: HeroStickerKind) => {
    if (isLocked || !isWbEnabled('wbStickersShapes')) return;
    const id = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const defaultLabel =
      kind === 'badge'
        ? 'PRO GYM'
        : kind === 'check-badge'
          ? 'Certified Coach'
          : kind === 'text-box'
            ? 'Custom Image Text'
            : kind === 'rect' || kind === 'rounded-rect'
              ? 'BOX TEXT'
              : undefined;
    const newItem: HeroStickerItem = {
      id,
      kind,
      page: previewPage,
      label: defaultLabel,
      x: 50,
      y: previewPage === 'home' ? 26 : 30,
      scale: 1,
      rotate: 0,
      color: draft?.theme?.primaryColor || '#D1F568',
      opacity: 1,
    };
    updateDraft((d) => ({
      ...d,
      hero: {
        ...(d.hero || {}),
        stickers: [...(d.hero?.stickers || []), newItem],
      },
    }));
    setSelectedStickerId(id);
    setStep('home');
  };

  const handleUpdateSticker = (id: string, patch: Partial<HeroStickerItem>) => {
    if (isLocked) return;
    updateDraft((d) => ({
      ...d,
      hero: {
        ...(d.hero || {}),
        stickers: (d.hero?.stickers || []).map((st: HeroStickerItem) => (st.id === id ? { ...st, ...patch } : st)),
      },
    }));
  };

  const handleDeleteSticker = (id: string) => {
    if (isLocked) return;
    updateDraft((d) => ({
      ...d,
      hero: {
        ...(d.hero || {}),
        stickers: (d.hero?.stickers || []).filter((st: HeroStickerItem) => st.id !== id),
      },
    }));
    if (selectedStickerId === id) setSelectedStickerId(null);
    if (quickEditArea === `sticker:${id}`) setQuickEditArea(null);
  };

  const handleDoubleClickArea = (area: string) => {
    if (isLocked) return;
    if (area.startsWith('block:')) {
      setQuickEditArea(area);
      return;
    }
    if (area === 'aboutStory' || area === 'aboutOwner') {
      setStep('about');
      setMobilePane('editor');
      toast({ title: area === 'aboutOwner' ? 'Opened Owner editor' : 'Opened Our Story editor', variant: 'info' });
      return;
    }
    if (area.startsWith('sticker:')) {
      setSelectedStickerId(area.slice('sticker:'.length));
      setStep('home');
      setQuickEditArea(area);
      return;
    }
    setSelectedElement(area as HeroElementKey);
    setStep('home');
    setQuickEditArea(area);
  };

  // Machines CRUD state
  const [machines, setMachines] = useState<PublicMachineItem[]>([]);
  const [machineSearch, setMachineSearch] = useState('');
  const [machineCatFilter, setMachineCatFilter] = useState('All');
  const [machinePartFilter, setMachinePartFilter] = useState('All');
  const [newCatInput, setNewCatInput] = useState('');
  const [newPartInput, setNewPartInput] = useState('');
  const [newMachine, setNewMachine] = useState({ name: '', category: 'Strength', muscleGroup: 'Full Body', description: '', image: '' });
  const [editMachineTarget, setEditMachineTarget] = useState<PublicMachineItem | null>(null);
  const [deleteMachineTarget, setDeleteMachineTarget] = useState<PublicMachineItem | null>(null);

  // Gallery bulk select + edit + zoom image modal
  const [selectedGalleryIds, setSelectedGalleryIds] = useState<Set<string>>(new Set());
  const [editGalleryTarget, setEditGalleryTarget] = useState<any | null>(null);
  const [zoomImage, setZoomImage] = useState<{ url: string; title: string; subtitle?: string } | null>(null);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setFeatureDisabled(false);
    try {
      const res = await apiFetch<{
        gymSlug: string;
        gymName: string;
        gymCode?: string | null;
        websiteFeatures?: Record<string, boolean>;
        config: any;
        machines: PublicMachineItem[];
      }>('/website/config');
      setGymSlug(res.gymSlug);
      setGymName(res.gymName);
      setAssignedGymCode(res.gymCode ?? null);
      setWebsiteFeatures(res.websiteFeatures || {});
      if (res.websiteFeatures?.wbTemplates === false) {
        setStep((prev) => (prev === 'template' ? 'theme' : prev));
      }
      setIsPublished(Boolean(res.config?.isPublished));
      setEditUnlockedAfterPublish(Boolean(res.config?.editUnlockedAfterPublish));
      setPublishedAt(res.config?.publishedAt ?? null);
      setCustomDomain(res.config?.customDomain ?? '');
      setDomainVerified(Boolean(res.config?.domainVerified));
      setDraft(res.config?.draftConfig || res.config);
      setMachines(res.machines || []);
      setHasUnsaved(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setFeatureDisabled(true);
      } else {
        toast({
          title: 'Failed to load website builder',
          description: err instanceof ApiError ? err.message : undefined,
          variant: 'error',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const updateDraft = (updater: (prev: any) => any) => {
    if (isLocked) {
      toast({ title: 'Website is locked', description: 'Ask Super Admin to unlock editing.', variant: 'error' });
      return;
    }
    setDraft((prev: any) => {
      if (!prev) return prev;
      setUndoDraft(prev);
      draftVersionRef.current += 1;
      setHasUnsaved(true);
      return updater(prev);
    });
  };

  const handleSaveDraft = useCallback(async (silent = false): Promise<boolean> => {
    if (!draft) return false;
    const versionAtStart = draftVersionRef.current;
    setSaving(true);
    try {
      await apiFetch('/website/draft', {
        method: 'PUT',
        body: JSON.stringify({ ...draft, customDomain: customDomain.trim() || null }),
      });
      if (draftVersionRef.current === versionAtStart) {
        setHasUnsaved(false);
      }
      if (!silent) toast({ title: 'Draft saved', variant: 'success' });
      return true;
    } catch (err) {
      if (!silent) {
        toast({
          title: 'Save failed',
          description: err instanceof ApiError ? err.message : undefined,
          variant: 'error',
        });
      }
      return false;
    } finally {
      setSaving(false);
    }
  }, [draft, customDomain, toast]);

  // Auto-save draft changes after 1.2s of inactivity so page refresh never loses edits
  useEffect(() => {
    if (!hasUnsaved || !draft || isLocked || loading) return;
    const timer = setTimeout(() => {
      void handleSaveDraft(true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [hasUnsaved, draft, isLocked, loading, handleSaveDraft]);

  const handlePublish = async () => {
    const code = publishGymCode.trim();
    if (!isPublished && !/^\d{6}$/.test(code)) {
      setStep('publish');
      toast({
        title: '6-digit Gym Code required',
        description: 'Enter your gym 6-digit code in 9. Publish before publishing.',
        variant: 'error',
      });
      return;
    }
    if (isPublished && assignedGymCode && code !== assignedGymCode) {
      setStep('publish');
      toast({
        title: 'Confirm your 6-digit Gym Code',
        description: 'Re-enter the assigned 6-digit Gym Code in 9. Publish to confirm republish.',
        variant: 'error',
      });
      return;
    }
    setPublishing(true);
    try {
      const saved = await handleSaveDraft(true);
      if (!saved) {
        toast({
          title: 'Publish aborted',
          description: 'Could not save your latest draft changes. Please try again.',
          variant: 'error',
        });
        return;
      }
      const res = await apiFetch<{ config: any; publicUrl: string }>('/website/publish', {
        method: 'POST',
        body: JSON.stringify(/^\d{6}$/.test(code) ? { gymCode: code } : {}),
      });
      if (/^\d{6}$/.test(code)) setAssignedGymCode(code);
      setIsPublished(true);
      setPublishedAt(res.config?.publishedAt ?? new Date().toISOString());
      setHasUnsaved(false);
      toast({
        title: isPublished ? 'Website republished!' : 'Website is now LIVE!',
        description: res.publicUrl,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Publish failed',
        description: err instanceof ApiError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setPublishing(false);
    }
  };

  const safeCompressImage = async (file: File, maxW = 1400): Promise<string | null> => {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid file type', description: 'Please select an image file.', variant: 'error' });
      return null;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: 'Image too large', description: 'Maximum allowed image size is 10MB.', variant: 'error' });
      return null;
    }
    try {
      return await compressImage(file, maxW);
    } catch (err) {
      toast({
        title: 'Failed to process image',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
      return null;
    }
  };

  const handleRevert = async () => {
    try {
      const res = await apiFetch<{ config: any }>('/website/revert', { method: 'POST' });
      setDraft(res.config?.draftConfig || res.config);
      setCustomDomain(res.config?.customDomain ?? '');
      setUndoDraft(null);
      setHasUnsaved(false);
      toast({ title: 'Reverted to last published version', variant: 'info' });
    } catch (err) {
      toast({ title: 'Revert failed', description: err instanceof ApiError ? err.message : undefined, variant: 'error' });
    }
  };

  const lowContrast = useMemo(() => {
    if (!draft?.theme) return false;
    return contrastRatio(draft.theme.textColor, draft.theme.bgColor) < 4.5;
  }, [draft?.theme]);

  const previewData: SiteData | null = useMemo(() => {
    if (!draft) return null;
    return {
      gymProfile: {
        name: draft.branding?.displayName !== undefined ? (draft.branding.displayName || 'Your Gym') : (gymName || 'Your Gym'),
        slug: gymSlug || 'demo-gym',
        logo: draft.branding?.logo || null,
        favicon: draft.branding?.favicon || null,
        tagline: draft.branding?.tagline || '',
        address: draft.contact?.address || '',
        city: '',
        phone: draft.contact?.phone || '',
        email: draft.contact?.email || '',
      },
      websiteConfig: {
        templateId: draft.templateId || 'agency-pro',
        theme: draft.theme,
        pages: draft.pages || { home: true, machines: true, gallery: true, about: true, contact: true },
        homeSections: draft.homeSections || [],
        hero: draft.hero,
        about: draft.about,
        timings: draft.timings || [],
        socialLinks: draft.socialLinks || {},
        contact: draft.contact || {},
        seo: draft.seo || {},
        customDomain: customDomain || null,
        publishedAt,
        customTexts: draft.customTexts || {},
        hiddenBlocks: draft.hiddenBlocks || [],
        customStyles: draft.customStyles || {},
      },
      plans: [],
      trainers: [],
      machines,
      gallery: (draft.galleryItems || []).filter((g: any) => g.visible !== false),
      testimonials: (draft.testimonials || []).filter((t: any) => t.visible !== false),
    };
  }, [draft, gymName, gymSlug, customDomain, publishedAt, machines]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A1020] p-6 text-[#CDB4DB]">
        <Skeleton className="h-[85vh] w-full" />
      </div>
    );
  }

  if (featureDisabled) {
    return (
      <div className="min-h-screen bg-[#0A1020] flex items-center justify-center p-6 text-[#CDB4DB]">
        <EmptyState
          icon={Globe}
          title="Website Builder is disabled"
          description="Your Super Admin has turned off the Website Builder feature for this gym."
        />
      </div>
    );
  }

  const ActiveTemplate = getTemplateEntry(draft?.templateId).Component;
  const liveUrl = typeof window !== 'undefined' ? `${window.location.origin}/site/${gymSlug}` : `/site/${gymSlug}`;

  const moveArrayItem = <T,>(arr: T[], idx: number, dir: -1 | 1): T[] => {
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return arr;
    const copy = [...arr];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    return copy;
  };

  const handleElementTransform = (
    el: HeroElementKey,
    patch: HeroElementTransform
  ) => {
    if (isLocked) return;
    setDraft((prev: any) => {
      if (!prev) return prev;
      const existing = prev.hero?.layout?.[el] || { x: 0, y: 0, scale: 1, rotate: 0 };
      draftVersionRef.current += 1;
      setHasUnsaved(true);
      return {
        ...prev,
        hero: {
          ...(prev.hero || {}),
          layout: {
            ...(prev.hero?.layout || {}),
            [el]: {
              ...existing,
              x: patch.x !== undefined ? patch.x : (existing.x ?? 0),
              y: patch.y !== undefined ? patch.y : (existing.y ?? 0),
              scale: patch.scale !== undefined ? patch.scale : (existing.scale ?? 1),
              rotate: patch.rotate !== undefined ? patch.rotate : (existing.rotate ?? 0),
              widthPct: 'widthPct' in patch ? patch.widthPct : existing.widthPct,
              width: 'width' in patch ? patch.width : existing.width,
              height: 'height' in patch ? patch.height : existing.height,
              offsetX: 'offsetX' in patch ? patch.offsetX : existing.offsetX,
              offsetY: 'offsetY' in patch ? patch.offsetY : existing.offsetY,
            },
          },
        },
      };
    });
  };

  return (
    <>
      <div className="lg:hidden min-h-[100dvh] bg-[#0A1020] text-[#CDB4DB] flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="w-full max-w-md rounded-2xl border border-[#CDB4DB]/15 bg-[#151F35] p-8 shadow-md"
        >
          <div className="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[#CDB4DB]/15 bg-[#0A1020] text-[#ffc8dd]">
            <Monitor className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-[#F1F5F9]">
            Website Builder is Desktop-Only
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#8996AD]">
            The live canvas and drag-and-drop hero editor require a desktop screen at least 1024px wide. Switch to a laptop or desktop browser to customize and publish your gym website.
          </p>
          <div className="mt-6">
            <Link
              href="/dashboard"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#ffc8dd] px-4 py-2.5 text-sm font-bold text-[#0A1020] shadow-sm transition-transform hover:brightness-95 active:scale-[0.98]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Dashboard</span>
            </Link>
          </div>
        </motion.div>
      </div>

      <div className="hidden lg:flex min-h-[100dvh] bg-[#0A1020] text-[#CDB4DB] flex-col">
      {loading || !draft ? (
        <div className="flex flex-1 items-center justify-center p-8 text-sm text-[#8996AD]">
          {loading ? 'Loading Website Builder…' : 'Sign in to access Website Builder.'}
        </div>
      ) : (
        <>
      {/* Full-Width Standalone Studio Top Bar (no admin sidebar) */}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-[#CDB4DB]/[0.08] bg-[#151F35]/95 backdrop-blur-md px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <a
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.12] bg-[#0A1020] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] hover:border-[#ffc8dd]/50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Admin Panel</span>
          </a>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold text-[#CDB4DB]">
              Website Builder {gymName ? `· ${gymName}` : ''}
            </h1>
            <p className="truncate text-[11px] text-[#8996AD]">Drag any hero element with mouse or use sliders to resize &amp; move</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasUnsaved && (
            <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-300">
              Unsaved draft changes
            </span>
          )}
          {undoDraft && (
            <button
              type="button"
              onClick={() => {
                draftVersionRef.current += 1;
                setDraft(undoDraft);
                setHasUnsaved(true);
                setUndoDraft(null);
                toast({ title: 'Undid last change', variant: 'info' });
              }}
              className="rounded-xl border border-[#CDB4DB]/[0.12] bg-[#1B2942] px-3 py-1.5 text-xs text-[#CDB4DB]"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            disabled={saving || isLocked}
            onClick={() => handleSaveDraft(false)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
              hasUnsaved
                ? 'bg-[#ffc8dd] text-[#0A1020] shadow-sm'
                : 'border border-[#ffc8dd]/40 bg-[#1B2942] text-[#ffc8dd] hover:bg-[#ffc8dd]/15'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : hasUnsaved ? 'Save Changes' : 'Saved'}</span>
          </button>
          <button
            type="button"
            onClick={() => setFullPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.12] bg-[#1B2942] px-3 py-1.5 text-xs font-medium text-[#CDB4DB] hover:border-[#D1F568]/50"
          >
            <Eye className="h-3.5 w-3.5 text-[#D1F568]" />
            <span>Preview Changes</span>
          </button>
          {isPublished && (
            <a
              href={`/site/${gymSlug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.12] bg-[#151F35] px-3 py-1.5 text-xs font-medium text-[#8996AD] hover:text-[#CDB4DB]"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Live Site</span>
            </a>
          )}
          <button
            type="button"
            disabled={publishing || !isWbEnabled('wbPublish')}
            onClick={handlePublish}
            title={!isWbEnabled('wbPublish') ? 'Disabled by Super Admin' : undefined}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D1F568] px-4 py-1.5 text-xs font-semibold text-[#0A1020] disabled:opacity-40"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{publishing ? 'Publishing...' : isPublished ? 'Republish' : 'Publish'}</span>
          </button>
        </div>
      </header>
      <main className="flex-1 p-4 sm:p-5">
      {isTemplateLocked && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <Lock className="h-4 w-4 shrink-0 text-amber-300" />
          <div>
            <p className="font-semibold text-amber-100">Template is locked after publish</p>
            <p className="text-amber-200/80">
              You can edit your text, images, machines, gallery, and click Republish anytime. Switching to a different template requires Super Admin approval (max 3 sites per 6-digit code).
            </p>
          </div>
        </div>
      )}
      {/* Mobile / Tablet Pane Switcher (hidden on xl desktop where both columns sit side-by-side) */}
      <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-1.5 xl:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('editor')}
          className={`rounded-lg py-2 text-xs font-semibold transition ${
            mobilePane === 'editor' ? 'bg-[#ffc8dd] text-[#0A1020]' : 'text-[#8996AD]'
          }`}
        >
          1. Edit Controls
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('preview')}
          className={`rounded-lg py-2 text-xs font-semibold transition ${
            mobilePane === 'preview' ? 'bg-[#D1F568] text-[#0A1020]' : 'text-[#8996AD]'
          }`}
        >
          2. Live Preview ({previewDevice})
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Compact 9-Step Controls (scrolls horizontally on narrow mobile screens) */}
        <div className={`xl:col-span-4 space-y-4 ${mobilePane === 'preview' ? 'hidden xl:block' : ''}`}>
          <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap gap-1.5 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-2">
            {STEPS.filter((s) => {
              const map: Record<BuilderStep, string> = {
                template: 'wbTemplates',
                theme: 'wbThemeColors',
                home: 'wbHeroEditor',
                machines: 'wbMachinesEditor',
                gallery: 'wbGalleryEditor',
                about: 'wbAboutEditor',
                contact: 'wbContactTimings',
                seo: 'wbSeoDomain',
                publish: 'wbPublish',
              };
              return isWbEnabled(map[s.key]);
            }).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStep(s.key)}
                className={`shrink-0 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  step === s.key ? 'bg-[#ffc8dd] text-[#0A1020]' : 'text-[#8996AD] hover:text-[#CDB4DB]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#1B2942] p-5 space-y-4">
            {step === 'template' && isWbEnabled('wbTemplates') && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#CDB4DB]">Choose a layout template</h2>
                  <span className="rounded-full bg-[#151F35] px-2.5 py-0.5 text-[11px] text-[#D1F568]">
                    {TEMPLATE_REGISTRY.length} templates
                  </span>
                </div>
                <p className="text-xs text-[#8996AD]">Switching templates keeps your text, photos, and colors intact (or apply a template&apos;s signature colors).</p>
                <div className="max-h-[480px] overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {TEMPLATE_REGISTRY.map((tpl) => {
                    const active = draft.templateId === tpl.id;
                    return (
                      <div
                        key={tpl.id}
                        className={`rounded-xl border p-2.5 text-left transition-all ${
                          active ? 'border-[#ffc8dd] bg-[#151F35]' : 'border-[#CDB4DB]/[0.08] bg-[#0A1020]/60 hover:border-[#CDB4DB]/30'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={isTemplateLocked}
                          onClick={() =>
                            updateDraft((d) => {
                              const curTitle = (d.hero?.title || '').trim();
                              const isDefaultTitle =
                                !curTitle ||
                                /^train harder at /i.test(curTitle) ||
                                TEMPLATE_REGISTRY.some((x) => x.defaultContent.heroTitle.toLowerCase() === curTitle.toLowerCase());
                              return {
                                ...d,
                                templateId: tpl.id,
                                theme: { ...tpl.defaultTheme },
                                hero: {
                                  ...(d.hero || {}),
                                  title: isDefaultTitle ? tpl.defaultContent.heroTitle : curTitle,
                                  subtitle: isDefaultTitle ? tpl.defaultContent.heroSubtitle : d.hero?.subtitle,
                                  ctaText: isDefaultTitle ? tpl.defaultContent.ctaText : d.hero?.ctaText,
                                },
                              };
                            })
                          }
                          className="w-full text-left disabled:opacity-60"
                        >
                          {tpl.thumbnail.previewImage ? (
                            <div className="mb-2 overflow-hidden rounded-lg border border-[#CDB4DB]/[0.08]">
                              <img
                                src={tpl.thumbnail.previewImage}
                                alt={tpl.name}
                                loading="lazy"
                                className="h-24 w-full object-cover"
                              />
                            </div>
                          ) : (
                            <div className="mb-2 flex h-16 items-center justify-between rounded-lg px-3" style={{ backgroundColor: tpl.thumbnail.bg }}>
                              <span className="text-[10px] font-semibold" style={{ color: tpl.thumbnail.primary }}>{tpl.thumbnail.layoutTag}</span>
                              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: tpl.thumbnail.accent }} />
                            </div>
                          )}
                          <p className="text-xs font-semibold text-[#CDB4DB] truncate">{tpl.name}</p>
                          <p className="text-[11px] text-[#8996AD]">{tpl.category}</p>
                        </button>
                        {active && !isLocked && (
                          <div className="mt-2 flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateDraft((d) => ({ ...d, theme: { ...tpl.defaultTheme } }))}
                              className="flex-1 rounded-lg border border-[#CDB4DB]/[0.14] bg-[#1B2942] px-2 py-1 text-[10px] font-medium text-[#D1F568] hover:bg-[#1B2942]/80"
                            >
                              Reset Colors
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((d) => ({
                                  ...d,
                                  hero: {
                                    ...(d.hero || {}),
                                    title: tpl.defaultContent.heroTitle,
                                    subtitle: tpl.defaultContent.heroSubtitle,
                                    ctaText: tpl.defaultContent.ctaText,
                                  },
                                }))
                              }
                              className="flex-1 rounded-lg border border-[#CDB4DB]/[0.14] bg-[#1B2942] px-2 py-1 text-[10px] font-medium text-[#ffc8dd] hover:bg-[#1B2942]/80"
                            >
                              Reset Text
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 'theme' && draft?.theme && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#CDB4DB]">Theme Mode, Colors &amp; Typography</h2>
                  <button
                    type="button"
                    onClick={() => {
                      const def = getTemplateEntry(draft.templateId).defaultTheme;
                      updateDraft((d) => ({ ...d, theme: { ...def, mode: 'dark' } }));
                    }}
                    className="text-xs text-[#ffc8dd] underline"
                  >
                    Reset to template default
                  </button>
                </div>

                {/* Dark / Light Mode Toggle (Default: Dark) */}
                {(() => {
                  const activeMode: 'dark' | 'light' =
                    draft.theme.mode === 'light'
                      ? 'light'
                      : draft.theme.mode === 'dark'
                        ? 'dark'
                        : contrastRatio('#F8FAFC', draft.theme.bgColor) >= 3.5
                          ? 'dark'
                          : 'light';
                  const switchMode = (nextMode: 'dark' | 'light') => {
                    updateDraft((d) => ({
                      ...d,
                      theme: {
                        ...d.theme,
                        mode: nextMode,
                        bgColor: nextMode === 'light' ? '#F8FAFC' : '#0b0b0d',
                        textColor: nextMode === 'light' ? '#0F172A' : '#F4F3F8',
                        mutedColor: nextMode === 'light' ? '#475569' : '#A1A0B0',
                      },
                    }));
                  };
                  return (
                    <div className="rounded-xl border border-[#CDB4DB]/12 bg-[#0A1020] p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#CDB4DB]">Appearance Mode</span>
                        <span className="text-[10px] text-[#8996AD]">Default: Dark Mode</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => switchMode('dark')}
                          className={`rounded-lg py-2 font-semibold transition ${
                            activeMode === 'dark'
                              ? 'bg-[#a64dff] text-white'
                              : 'border border-[#CDB4DB]/15 bg-[#151F35] text-[#8996AD]'
                          }`}
                        >
                          Dark Mode (Default)
                        </button>
                        <button
                          type="button"
                          onClick={() => switchMode('light')}
                          className={`rounded-lg py-2 font-semibold transition ${
                            activeMode === 'light'
                              ? 'bg-[#D1F568] text-[#0A1020]'
                              : 'border border-[#CDB4DB]/15 bg-[#151F35] text-[#8996AD]'
                          }`}
                        >
                          Light Mode
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {lowContrast && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-300">
                    WCAG AA auto-guard active: Low contrast detected in your custom pick — readable text &amp; button contrast will be enforced automatically on the live site.
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  {([
                    ['primaryColor', 'Primary'],
                    ['accentColor', 'Accent'],
                    ['bgColor', 'Background'],
                    ['textColor', 'Text'],
                    ['mutedColor', 'Muted'],
                  ] as const).map(([field, label]) => (
                    <label key={field} className="space-y-1 block">
                      <span className="text-[#8996AD]">{label}</span>
                      <input
                        type="color"
                        value={draft.theme[field]}
                        onChange={(e) =>
                          updateDraft((d) => ({ ...d, theme: { ...d.theme, [field]: e.target.value } }))
                        }
                        className="h-9 w-full cursor-pointer rounded-lg border border-[#CDB4DB]/[0.1] bg-[#0A1020]"
                      />
                    </label>
                  ))}
                </div>

                <div>
                  <p className="text-xs text-[#8996AD] mb-2">Verified High-Contrast Palettes</p>
                  <div className="flex flex-wrap gap-2">
                    {COLOR_PALETTES.map((pal) => (
                      <button
                        key={pal.name}
                        type="button"
                        onClick={() => updateDraft((d) => ({ ...d, theme: { ...d.theme, ...pal.theme } }))}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-2.5 py-1.5 text-[11px] text-[#CDB4DB] hover:border-[#D1F568]/60"
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-white/20"
                          style={{ backgroundColor: pal.theme.primaryColor }}
                        />
                        <span
                          className="h-3 w-3 rounded-full border border-white/20"
                          style={{ backgroundColor: pal.theme.bgColor }}
                        />
                        <span>{pal.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[#8996AD] mb-1">Font pair</label>
                    <select
                      value={draft.theme.fontPair}
                      onChange={(e) => updateDraft((d) => ({ ...d, theme: { ...d.theme, fontPair: e.target.value } }))}
                      className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                    >
                      {Object.entries(FONT_PAIR_MAP).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#8996AD] mb-1">Corner radius</label>
                    <select
                      value={draft.theme.radius}
                      onChange={(e) => updateDraft((d) => ({ ...d, theme: { ...d.theme, radius: e.target.value } }))}
                      className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                    >
                      <option value="sharp">Sharp (2px)</option>
                      <option value="soft">Soft (12px)</option>
                      <option value="round">Round (24px)</option>
                    </select>
                  </div>
                </div>

                {isWbEnabled('wbStickersShapes') && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CDB4DB]/[0.1] bg-[#151F35] p-3 text-xs">
                    <span className="text-[#8996AD]">Add custom text overlay on hero / image</span>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => {
                        const nextId = `txt_${Date.now()}`;
                        updateDraft((d) => ({
                          ...d,
                          hero: {
                            ...d.hero,
                            stickers: [
                              ...(d.hero.stickers || []),
                              {
                                id: nextId,
                                kind: 'text-box',
                                page: previewPage,
                                label: 'NEW TEXT',
                                x: 20,
                                y: 26,
                                scale: 1,
                                color: d.theme.primaryColor || '#FFFFFF',
                                opacity: 1,
                                rotate: 0,
                              },
                            ],
                          },
                        }));
                        setSelectedStickerId(nextId);
                        toast({ title: 'Text added — double-click it on preview to edit', variant: 'success' });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#D1F568] px-3 py-1.5 font-semibold text-[#0A1020] disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Text</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {step === 'home' && draft?.hero && (
              <div className="space-y-4 text-xs">
                <h2 className="text-sm font-semibold text-[#CDB4DB]">Hero Branding, Text &amp; Logo</h2>

                {/* Gym Name & Logo Upload (Crop & Zoom) */}
                <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3 space-y-3">
                  <input
                    type="text"
                    disabled={isLocked}
                    value={draft.branding?.displayName ?? gymName ?? ''}
                    onChange={(e) =>
                      updateDraft((d) => ({
                        ...d,
                        branding: { ...(d.branding || {}), displayName: e.target.value },
                      }))
                    }
                    placeholder="Gym Name (shown on hero)"
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                  />
                  <PhotoUploadCropper
                    label="Website Logo"
                    value={draft.branding?.logo || ''}
                    aspectRatio={1}
                    aspectLabel="1:1"
                    aspectOptions={LOGO_ASPECT_OPTIONS}
                    preserveTransparency
                    uploadPurpose="gym_logo"
                    disabled={isLocked}
                    onChange={(nextUrl) =>
                      updateDraft((d) => ({
                        ...d,
                        branding: { ...(d.branding || {}), logo: nextUrl },
                      }))
                    }
                  />
                  <input
                    type="text"
                    disabled={isLocked}
                    value={draft.branding?.tagline ?? ''}
                    onChange={(e) =>
                      updateDraft((d) => ({
                        ...d,
                        branding: { ...(d.branding || {}), tagline: e.target.value },
                      }))
                    }
                    placeholder="Small tagline above headline (optional, e.g. PERSONAL TRAINER)"
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                  />
                </div>

                <div>
                  <label className="block text-[#8996AD] mb-1">Hero Headline (press Enter for 2-color line split)</label>
                  <textarea
                    rows={2}
                    disabled={isLocked}
                    value={draft.hero.title}
                    onChange={(e) => updateDraft((d) => ({ ...d, hero: { ...d.hero, title: e.target.value } }))}
                    placeholder="e.g. TRAIN&#10;YOUR BODY"
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                  />
                </div>
                <textarea
                  rows={2}
                  disabled={isLocked}
                  value={draft.hero.subtitle}
                  onChange={(e) => updateDraft((d) => ({ ...d, hero: { ...d.hero, subtitle: e.target.value } }))}
                  placeholder="Hero subtitle / short description"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    disabled={isLocked}
                    value={draft.hero.ctaText}
                    onChange={(e) => updateDraft((d) => ({ ...d, hero: { ...d.hero, ctaText: e.target.value } }))}
                    placeholder="CTA button text (e.g. START TODAY)"
                    className="flex-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                  />
                  <input
                    type="text"
                    disabled={isLocked}
                    value={draft.contact?.phone ?? ''}
                    onChange={(e) =>
                      updateDraft((d) => ({
                        ...d,
                        contact: { ...(d.contact || {}), phone: e.target.value },
                      }))
                    }
                    placeholder="Call / Phone number"
                    className="w-44 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-3 py-2 text-[#CDB4DB]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{draft.hero.image ? 'Replace Hero Background Photo' : 'Custom Hero Photo (optional)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isLocked}
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const dataUrl = await safeCompressImage(f, 1400);
                        if (!dataUrl) return;
                        updateDraft((d) => ({ ...d, hero: { ...d.hero, image: dataUrl } }));
                      }}
                    />
                  </label>
                  {draft.hero.image && !isLocked && (
                    <button
                      type="button"
                      onClick={() => updateDraft((d) => ({ ...d, hero: { ...d.hero, image: '' } }))}
                      className="text-rose-400 hover:underline"
                    >
                      Use Template Background
                    </button>
                  )}
                </div>

                {/* Element Size & Manual Movement Controls */}
                {(() => {
                  const currentLayout = draft.hero.layout || {};
                  const cur = currentLayout[selectedElement] || { x: 0, y: 0, scale: 1, rotate: 0 };
                  const curX = Number(cur.x ?? 0);
                  const curY = Number(cur.y ?? 0);
                  const curScale = Number(cur.scale ?? 1);
                  const curRotate = Number(cur.rotate ?? 0);
                  const curWidthPct = cur.widthPct !== undefined ? Number(cur.widthPct) : undefined;
                  const patchTransform = (patch: Record<string, unknown>) =>
                    updateDraft((d) => ({
                      ...d,
                      hero: {
                        ...d.hero,
                        layout: {
                          ...(d.hero.layout || {}),
                          [selectedElement]: {
                            ...cur,
                            x: curX,
                            y: curY,
                            scale: curScale,
                            rotate: curRotate,
                            ...(curWidthPct !== undefined ? { widthPct: curWidthPct } : {}),
                            ...patch,
                          },
                        },
                      },
                    }));
                  const elements: Array<{ key: HeroElementKey; label: string }> = [
                    { key: 'headline', label: 'Headline' },
                    { key: 'subtitle', label: 'Subtitle' },
                    { key: 'cta', label: 'CTA Button' },
                    { key: 'headerCta', label: 'Header CTA' },
                    { key: 'phone', label: 'Phone' },
                    { key: 'outlineWord', label: 'Outline Word' },
                    { key: 'heroImage', label: 'Hero Image' },
                  ];
                  return (
                    <div className="rounded-xl border border-[#CDB4DB]/[0.1] bg-[#151F35] p-3 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-[#CDB4DB]">Element Size &amp; Movement (Click on preview or pick)</p>
                        <button
                          type="button"
                          disabled={isTemplateLocked}
                          onClick={() => {
                            if (typeof window !== 'undefined') {
                              try {
                                window.localStorage.removeItem(`website-builder:headerCta:${gymSlug || 'default'}`);
                              } catch {
                                // Ignore
                              }
                            }
                            updateDraft((d) => ({
                              ...d,
                              hero: { ...d.hero, layout: { headerCta: { rotate: 0 } } },
                            }));
                          }}
                          className="text-[11px] text-[#8996AD] hover:text-[#CDB4DB] disabled:opacity-40"
                        >
                          Reset All
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {elements.map((el) => (
                          <button
                            key={el.key}
                            type="button"
                            onClick={() => setSelectedElement(el.key)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                              selectedElement === el.key
                                ? 'bg-[#D1F568] text-[#0A1020]'
                                : 'border border-[#CDB4DB]/[0.1] bg-[#0A1020] text-[#CDB4DB]'
                            }`}
                          >
                            {el.label}
                          </button>
                        ))}
                      </div>

                      {/* Size / Scale */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#8996AD]">Size: {Math.round(curScale * 100)}%</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => patchTransform({ scale: Math.max(0.5, Number((curScale - 0.05).toFixed(2))) })}
                              className="rounded border border-[#CDB4DB]/[0.14] bg-[#0A1020] px-2 py-0.5 text-[#CDB4DB]"
                            >
                              -
                            </button>
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => patchTransform({ scale: Math.min(2, Number((curScale + 0.05).toFixed(2))) })}
                              className="rounded border border-[#CDB4DB]/[0.14] bg-[#0A1020] px-2 py-0.5 text-[#CDB4DB]"
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={2}
                          step={0.05}
                          disabled={isLocked}
                          value={curScale}
                          onChange={(e) => patchTransform({ scale: Number(e.target.value) })}
                          className="w-full accent-[#D1F568]"
                        />
                      </div>

                      {/* Manual Movement X / Y + Directional Pad */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <span className="text-[11px] text-[#8996AD]">Move Left / Right: {curX}%</span>
                          <input
                            type="range"
                            min={-35}
                            max={35}
                            step={1}
                            disabled={isLocked}
                            value={curX}
                            onChange={(e) => patchTransform({ x: Number(e.target.value) })}
                            className="w-full accent-[#ffc8dd]"
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-[11px] text-[#8996AD]">Move Up / Down: {curY}%</span>
                          <input
                            type="range"
                            min={-35}
                            max={35}
                            step={1}
                            disabled={isLocked}
                            value={curY}
                            onChange={(e) => patchTransform({ y: Number(e.target.value) })}
                            className="w-full accent-[#ffc8dd]"
                          />
                        </div>
                      </div>

                      {/* Box Width (wraps words without changing font size) */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#8996AD]">Box Width (Wrap): {curWidthPct ? `${Math.round(curWidthPct)}%` : 'Auto'}</span>
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => patchTransform({ widthPct: undefined })}
                            className="rounded border border-[#CDB4DB]/[0.14] bg-[#0A1020] px-2 py-0.5 text-[#CDB4DB]"
                          >
                            Auto
                          </button>
                        </div>
                        <input
                          type="range"
                          min={12}
                          max={90}
                          step={1}
                          disabled={isLocked}
                          value={curWidthPct ?? 42}
                          onChange={(e) => patchTransform({ widthPct: Number(e.target.value) })}
                          className="w-full accent-[#D1F568]"
                        />
                      </div>

                      {/* Rotation (0°–360°) */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#8996AD]">Rotate: {curRotate}°</span>
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => patchTransform({ rotate: 0 })}
                            className="rounded border border-[#CDB4DB]/[0.14] bg-[#0A1020] px-2 py-0.5 text-[#CDB4DB]"
                          >
                            0°
                          </button>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          step={1}
                          disabled={isLocked}
                          value={curRotate}
                          onChange={(e) => patchTransform({ rotate: Number(e.target.value) })}
                          className="w-full accent-[#D1F568]"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-1.5">
                          <button type="button" disabled={isLocked} onClick={() => patchTransform({ x: Math.max(-35, curX - 2) })} className="rounded border border-[#CDB4DB]/[0.14] bg-[#0A1020] px-2.5 py-1 text-[#CDB4DB]">←</button>
                          <button type="button" disabled={isLocked} onClick={() => patchTransform({ y: Math.max(-35, curY - 2) })} className="rounded border border-[#CDB4DB]/[0.14] bg-[#0A1020] px-2.5 py-1 text-[#CDB4DB]">↑</button>
                          <button type="button" disabled={isLocked} onClick={() => patchTransform({ y: Math.min(35, curY + 2) })} className="rounded border border-[#CDB4DB]/[0.14] bg-[#0A1020] px-2.5 py-1 text-[#CDB4DB]">↓</button>
                          <button type="button" disabled={isLocked} onClick={() => patchTransform({ x: Math.min(35, curX + 2) })} className="rounded border border-[#CDB4DB]/[0.14] bg-[#0A1020] px-2.5 py-1 text-[#CDB4DB]">→</button>
                        </div>
                        <button
                          type="button"
                          disabled={isTemplateLocked}
                          onClick={() => {
                            if (selectedElement === 'headerCta' && typeof window !== 'undefined') {
                              try {
                                window.localStorage.removeItem(`website-builder:headerCta:${gymSlug || 'default'}`);
                              } catch {
                                // Ignore
                              }
                            }
                            patchTransform({
                              x: 0,
                              y: 0,
                              scale: 1,
                              rotate: 0,
                              widthPct: undefined,
                              width: undefined,
                              height: undefined,
                              offsetX: undefined,
                              offsetY: undefined,
                              color: '',
                              fontPair: '',
                              shape: 'default',
                              animation: 'none',
                            });
                          }}
                          className="text-[11px] text-[#ffc8dd] hover:underline disabled:opacity-40"
                        >
                          Reset {selectedElement}
                        </button>
                      </div>

                      {/* Per-Element Color, Font, Shape & Animation Effect */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#CDB4DB]/[0.08]">
                        <label className="space-y-1 block">
                          <span className="text-[11px] text-[#8996AD]">Element Color</span>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              disabled={isLocked}
                              value={cur.color || '#FFFFFF'}
                              onChange={(e) => patchTransform({ color: e.target.value })}
                              className="h-8 w-12 cursor-pointer rounded border border-[#CDB4DB]/[0.12] bg-[#0A1020]"
                            />
                            {cur.color && (
                              <button type="button" disabled={isLocked} onClick={() => patchTransform({ color: '' })} className="text-[10px] text-[#8996AD] hover:text-[#CDB4DB]">
                                Auto
                              </button>
                            )}
                          </div>
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] text-[#8996AD]">Animation Effect</span>
                          <select
                            disabled={isLocked}
                            value={cur.animation || 'none'}
                            onChange={(e) => patchTransform({ animation: e.target.value })}
                            className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-2.5 py-1.5 text-[11px] text-[#CDB4DB]"
                          >
                            <option value="none">None</option>
                            <option value="fade-up">Fade Up</option>
                            <option value="slide-left">Slide Left</option>
                            <option value="zoom-in">Zoom In</option>
                            <option value="glow-pulse">Glow Pulse</option>
                          </select>
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] text-[#8996AD]">Element Font</span>
                          <select
                            disabled={isLocked}
                            value={cur.fontPair || ''}
                            onChange={(e) => patchTransform({ fontPair: e.target.value })}
                            className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-2.5 py-1.5 text-[11px] text-[#CDB4DB]"
                          >
                            <option value="">Template Default</option>
                            {Object.entries(FONT_PAIR_MAP).map(([k, v]) => (
                              <option key={k} value={k}>{v.label}</option>
                            ))}
                          </select>
                        </label>
                        {selectedElement === 'cta' && (
                          <label className="space-y-1 block">
                            <span className="text-[11px] text-[#8996AD]">Button Shape</span>
                            <select
                              disabled={isLocked}
                              value={cur.shape || 'default'}
                              onChange={(e) => patchTransform({ shape: e.target.value })}
                              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-2.5 py-1.5 text-[11px] text-[#CDB4DB]"
                            >
                              <option value="default">Template Default</option>
                              <option value="rect">Sharp Rectangle</option>
                              <option value="pill">Pill Rounded</option>
                              <option value="skew">Skewed Sport</option>
                              <option value="outline">Outline Border</option>
                            </select>
                          </label>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Shapes, Stickers, Symbols, Boxes, Tick Marks & Image Text (Works on ANY Page) */}
                {isWbEnabled('wbStickersShapes') && (
                <div className="rounded-xl border border-[#CDB4DB]/[0.1] bg-[#151F35] p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#CDB4DB]">Shapes, Stickers &amp; Image Text ({previewPage})</p>
                    <span className="text-[10px] text-[#8996AD]">Adds to active preview tab</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['rect', '▭ Box'],
                        ['rounded-rect', '▢ Rounded Box'],
                        ['check', '✓ Tick Mark'],
                        ['check-badge', '✓ Tick Badge'],
                        ['text-box', 'T Image Text'],
                        ['star', '★ Star'],
                        ['flame', 'Flame'],
                        ['dumbbell', 'Dumbbell'],
                        ['zap', 'Bolt'],
                        ['crown', 'Crown'],
                        ['trophy', 'Trophy'],
                        ['shield', 'Shield'],
                        ['award', 'Award'],
                        ['heart', 'Heart'],
                        ['arrow-down', 'Arrow'],
                        ['circle', '● Circle'],
                        ['ring', '◯ Ring'],
                        ['slash', '/ Slash'],
                        ['badge', 'Sign / Badge'],
                      ] as Array<[HeroStickerKind, string]>
                    ).map(([kind, label]) => (
                      <button
                        key={kind}
                        type="button"
                        disabled={isLocked}
                        onClick={() => handleAddSticker(kind)}
                        className="rounded-lg border border-[#CDB4DB]/[0.14] bg-[#0A1020] px-2 py-1 text-[11px] font-medium text-[#CDB4DB] hover:border-[#D1F568]/60 hover:text-[#D1F568] disabled:opacity-40"
                      >
                        + {label}
                      </button>
                    ))}
                  </div>

                  {Array.isArray(draft.hero?.stickers) && draft.hero.stickers.length > 0 && (
                    <div className="space-y-2 border-t border-[#CDB4DB]/[0.08] pt-2">
                      <div className="flex flex-wrap gap-1.5">
                        {draft.hero.stickers.map((st: HeroStickerItem, i: number) => (
                          <div
                            key={st.id}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] ${
                              selectedStickerId === st.id
                                ? 'border-[#D1F568] bg-[#D1F568]/15 text-[#D1F568]'
                                : 'border-[#CDB4DB]/[0.12] bg-[#0A1020] text-[#CDB4DB]'
                            }`}
                          >
                            <button type="button" onClick={() => setSelectedStickerId(st.id)} className="font-medium capitalize">
                              {st.kind} #{i + 1}
                            </button>
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => handleDeleteSticker(st.id)}
                              title="Remove"
                              className="ml-1 text-rose-400 hover:text-rose-300"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>

                      {(() => {
                        const activeSt = (draft.hero.stickers as HeroStickerItem[]).find((s) => s.id === selectedStickerId);
                        if (!activeSt) return null;
                        return (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] p-2.5">
                            {['badge', 'rect', 'rounded-rect', 'check-badge', 'text-box'].includes(activeSt.kind) && (
                              <label className="sm:col-span-2 block space-y-1">
                                <span className="text-[11px] text-[#8996AD]">Text / Label</span>
                                <input
                                  type="text"
                                  disabled={isLocked}
                                  value={activeSt.label || ''}
                                  onChange={(e) => handleUpdateSticker(activeSt.id, { label: e.target.value })}
                                  className="w-full rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-2.5 py-1.5 text-xs text-[#CDB4DB]"
                                />
                              </label>
                            )}
                            <label className="block space-y-1">
                              <div className="flex items-center justify-between text-[11px] text-[#8996AD]">
                                <span>Size: {Math.round((activeSt.scale || 1) * 100)}%</span>
                                <span className="flex gap-1">
                                  <button
                                    type="button"
                                    disabled={isLocked}
                                    onClick={() =>
                                      handleUpdateSticker(activeSt.id, {
                                        scale: Math.max(0.4, Number(((activeSt.scale || 1) - 0.1).toFixed(2))),
                                      })
                                    }
                                    className="rounded border border-[#CDB4DB]/[0.15] px-1.5 text-[#CDB4DB]"
                                  >
                                    -
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isLocked}
                                    onClick={() =>
                                      handleUpdateSticker(activeSt.id, {
                                        scale: Math.min(3, Number(((activeSt.scale || 1) + 0.1).toFixed(2))),
                                      })
                                    }
                                    className="rounded border border-[#CDB4DB]/[0.15] px-1.5 text-[#CDB4DB]"
                                  >
                                    +
                                  </button>
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0.4}
                                max={3}
                                step={0.05}
                                disabled={isLocked}
                                value={activeSt.scale || 1}
                                onChange={(e) => handleUpdateSticker(activeSt.id, { scale: Number(e.target.value) })}
                                className="w-full accent-[#D1F568]"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="text-[11px] text-[#8996AD]">Rotate: {activeSt.rotate || 0}°</span>
                              <input
                                type="range"
                                min={0}
                                max={360}
                                step={5}
                                disabled={isLocked}
                                value={activeSt.rotate || 0}
                                onChange={(e) => handleUpdateSticker(activeSt.id, { rotate: Number(e.target.value) })}
                                className="w-full accent-[#ffc8dd]"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="text-[11px] text-[#8996AD]">Color</span>
                              <input
                                type="color"
                                disabled={isLocked}
                                value={activeSt.color || '#D1F568'}
                                onChange={(e) => handleUpdateSticker(activeSt.id, { color: e.target.value })}
                                className="h-8 w-12 cursor-pointer rounded border border-[#CDB4DB]/[0.12] bg-[#151F35]"
                              />
                            </label>
                            <div className="flex items-end justify-end">
                              <button
                                type="button"
                                disabled={isLocked}
                                onClick={() => handleDeleteSticker(activeSt.id)}
                                className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/25"
                              >
                                Remove Shape/Sticker
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
                )}

                <div className="space-y-1.5 pt-2">
                  <p className="font-semibold text-[#CDB4DB]">Sections Order &amp; Visibility</p>
                  {(draft.homeSections || []).map((sec: any, idx: number) => (
                    <div key={sec.id} className="flex items-center justify-between rounded-lg border border-[#CDB4DB]/[0.08] bg-[#151F35] px-3 py-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sec.visible !== false}
                          onChange={(e) =>
                            updateDraft((d) => ({
                              ...d,
                              homeSections: d.homeSections.map((s: any, i: number) =>
                                i === idx ? { ...s, visible: e.target.checked } : s
                              ),
                            }))
                          }
                        />
                        <span>{sec.label}</span>
                      </label>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((d) => ({
                              ...d,
                              homeSections: moveArrayItem(d.homeSections, idx, -1).map((s: any, i: number) => ({ ...s, order: i })),
                            }))
                          }
                          className="p-1 text-[#8996AD] hover:text-[#CDB4DB]"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((d) => ({
                              ...d,
                              homeSections: moveArrayItem(d.homeSections, idx, 1).map((s: any, i: number) => ({ ...s, order: i })),
                            }))
                          }
                          className="p-1 text-[#8996AD] hover:text-[#CDB4DB]"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step === 'machines' && (() => {
              const categories: string[] = Array.from(
                new Set([
                  ...(draft?.machineCategories || ['Strength', 'Cardio', 'Free Weights', 'Cable', 'Functional']),
                  ...machines.map((m) => m.category).filter(Boolean),
                ])
              );
              const parts: string[] = Array.from(
                new Set([
                  ...(draft?.machineParts || ['Full Body', 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core']),
                  ...machines.map((m) => m.muscleGroup).filter(Boolean),
                ])
              );
              const filteredMachines = machines.filter((m) => {
                if (machineCatFilter !== 'All' && m.category !== machineCatFilter) return false;
                if (machinePartFilter !== 'All' && m.muscleGroup !== machinePartFilter) return false;
                if (machineSearch && !m.name.toLowerCase().includes(machineSearch.toLowerCase())) return false;
                return true;
              });
              return (
                <div className="space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#CDB4DB]">Machines ({machines.length})</h2>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={async () => {
                        try {
                          const res = await apiFetch<{ machines: PublicMachineItem[] }>('/website/machines/bulk-preset', { method: 'POST' });
                          setMachines(res.machines || []);
                          toast({ title: 'Added preset machines', variant: 'success' });
                        } catch (err) {
                          toast({ title: err instanceof ApiError ? err.message : 'Failed', variant: 'error' });
                        }
                      }}
                      className="rounded-lg bg-[#D1F568] px-2.5 py-1 font-semibold text-[#0A1020] disabled:opacity-40"
                    >
                      + Add from preset list
                    </button>
                  </div>

                  {/* Custom Categories & Body Parts Manager */}
                  <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3 space-y-2.5">
                    <p className="font-semibold text-[#CDB4DB]">Categories &amp; Body Parts</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          disabled={isLocked}
                          value={newCatInput}
                          onChange={(e) => setNewCatInput(e.target.value)}
                          placeholder="New category (e.g. Plate Loaded)"
                          className="flex-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
                        />
                        <button
                          type="button"
                          disabled={isLocked || !newCatInput.trim()}
                          onClick={() => {
                            const val = newCatInput.trim();
                            if (!val) return;
                            updateDraft((d) => ({
                              ...d,
                              machineCategories: Array.from(new Set([...(d.machineCategories || categories), val])),
                            }));
                            setNewMachine((m) => ({ ...m, category: val }));
                            setNewCatInput('');
                            toast({ title: `Added category "${val}"`, variant: 'success' });
                          }}
                          className="rounded-lg bg-[#1B2942] px-2.5 py-1.5 text-[#D1F568] border border-[#CDB4DB]/[0.12] disabled:opacity-40"
                        >
                          + Cat
                        </button>
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          disabled={isLocked}
                          value={newPartInput}
                          onChange={(e) => setNewPartInput(e.target.value)}
                          placeholder="New body part (e.g. Glutes)"
                          className="flex-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
                        />
                        <button
                          type="button"
                          disabled={isLocked || !newPartInput.trim()}
                          onClick={() => {
                            const val = newPartInput.trim();
                            if (!val) return;
                            updateDraft((d) => ({
                              ...d,
                              machineParts: Array.from(new Set([...(d.machineParts || parts), val])),
                            }));
                            setNewMachine((m) => ({ ...m, muscleGroup: val }));
                            setNewPartInput('');
                            toast({ title: `Added part "${val}"`, variant: 'success' });
                          }}
                          className="rounded-lg bg-[#1B2942] px-2.5 py-1.5 text-[#D1F568] border border-[#CDB4DB]/[0.12] disabled:opacity-40"
                        >
                          + Part
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Add Machine Form */}
                  <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-3 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        disabled={isLocked}
                        value={newMachine.name}
                        onChange={(e) => setNewMachine((m) => ({ ...m, name: e.target.value }))}
                        placeholder="Machine name *"
                        className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                      />
                      <select
                        disabled={isLocked}
                        value={newMachine.muscleGroup}
                        onChange={(e) => setNewMachine((m) => ({ ...m, muscleGroup: e.target.value }))}
                        className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                      >
                        {parts.map((pt) => (
                          <option key={pt} value={pt}>{pt}</option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={newMachine.description}
                      onChange={(e) => setNewMachine((m) => ({ ...m, description: e.target.value }))}
                      placeholder="Short description / muscle focus (optional)"
                      className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        disabled={isLocked}
                        value={newMachine.category}
                        onChange={(e) => setNewMachine((m) => ({ ...m, category: e.target.value }))}
                        className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
                      >
                        {categories.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                      <label className="cursor-pointer rounded-lg border border-[#CDB4DB]/[0.1] bg-[#0A1020] px-3 py-2">
                        <span>{newMachine.image ? 'Photo ready ✓' : 'Upload photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isLocked}
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            const img = await safeCompressImage(f, 1400);
                            if (!img) return;
                            setNewMachine((m) => ({ ...m, image: img }));
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={async () => {
                          if (!newMachine.name.trim()) return;
                          try {
                            const res = await apiFetch<{ machine: PublicMachineItem }>('/website/machines', {
                              method: 'POST',
                              body: JSON.stringify(newMachine),
                            });
                            setMachines((prev) => [...prev, res.machine]);
                            setNewMachine({ name: '', category: categories[0] || 'Strength', muscleGroup: parts[0] || 'Full Body', description: '', image: '' });
                            toast({ title: 'Machine added', variant: 'success' });
                          } catch (err) {
                            toast({ title: err instanceof ApiError ? err.message : 'Add failed', variant: 'error' });
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#ffc8dd] px-3 py-2 font-semibold text-[#0A1020] disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Machine</span>
                      </button>
                    </div>
                  </div>

                  {/* Organize & Filter Bar */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="search"
                      value={machineSearch}
                      onChange={(e) => setMachineSearch(e.target.value)}
                      placeholder="Search machines..."
                      className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-1.5 text-[#CDB4DB]"
                    />
                    <select
                      value={machineCatFilter}
                      onChange={(e) => setMachineCatFilter(e.target.value)}
                      className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
                    >
                      <option value="All">All Categories</option>
                      {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <select
                      value={machinePartFilter}
                      onChange={(e) => setMachinePartFilter(e.target.value)}
                      className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]"
                    >
                      <option value="All">All Body Parts</option>
                      {parts.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>

                  <div className="max-h-72 overflow-y-auto space-y-2">
                    {filteredMachines.map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] px-3 py-2">
                        <div className="flex items-center gap-3 min-w-0">
                          {m.image ? (
                            <button
                              type="button"
                              onClick={() => setZoomImage({ url: m.image, title: m.name, subtitle: `${m.category} · ${m.muscleGroup}` })}
                              className="shrink-0 overflow-hidden rounded-lg border border-[#CDB4DB]/[0.12] hover:opacity-85"
                              title="Click to enlarge image"
                            >
                              <img src={m.image} alt={m.name} className="h-11 w-11 object-cover" />
                            </button>
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#0A1020] text-[10px] text-[#8996AD]">
                              No img
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#CDB4DB]">{m.name}</p>
                            <p className="text-[11px] text-[#8996AD]">{m.category} · {m.muscleGroup}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {m.image && (
                            <button
                              type="button"
                              onClick={() => setZoomImage({ url: m.image, title: m.name, subtitle: `${m.category} · ${m.muscleGroup}` })}
                              className="p-1 text-[#8996AD] hover:text-[#CDB4DB]"
                              title="View image"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => setEditMachineTarget({ ...m })}
                            className="p-1 text-[#D1F568] hover:opacity-80 disabled:opacity-40"
                            title="Edit machine"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={async () => {
                              const actualIdx = machines.findIndex((x) => x.id === m.id);
                              if (actualIdx <= 0) return;
                              const prevMachines = machines;
                              const reordered = moveArrayItem(machines, actualIdx, -1);
                              setMachines(reordered);
                              try {
                                await apiFetch('/website/machines/reorder', {
                                  method: 'PUT',
                                  body: JSON.stringify({ orderedIds: reordered.map((x) => x.id) }),
                                });
                              } catch (err) {
                                setMachines(prevMachines);
                                toast({
                                  title: 'Failed to reorder machines',
                                  description: err instanceof ApiError ? err.message : undefined,
                                  variant: 'error',
                                });
                              }
                            }}
                            className="p-1 text-[#8996AD] disabled:opacity-40"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => setDeleteMachineTarget(m)}
                            className="p-1 text-rose-400 disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {filteredMachines.length === 0 && (
                      <p className="py-4 text-center text-[#8996AD]">No machines match this filter.</p>
                    )}
                  </div>
                </div>
              );
            })()}

            {step === 'gallery' && (
              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#CDB4DB]">Gallery ({draft.galleryItems?.length || 0})</h2>
                  <div className="flex gap-2">
                    {selectedGalleryIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          updateDraft((d) => ({
                            ...d,
                            galleryItems: (d.galleryItems || []).filter((g: any) => !selectedGalleryIds.has(g.id)),
                          }));
                          setSelectedGalleryIds(new Set());
                        }}
                        className="rounded-lg border border-rose-500/40 px-2.5 py-1 text-rose-300"
                      >
                        Delete selected ({selectedGalleryIds.size})
                      </button>
                    )}
                    <label className="cursor-pointer rounded-lg bg-[#ffc8dd] px-3 py-1.5 font-semibold text-[#0A1020]">
                      <span>+ Multi-upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={async (e) => {
                          const files = Array.from(e.target.files || []);
                          e.target.value = '';
                          if (files.length === 0) return;
                          const results = await Promise.all(files.slice(0, 8).map((f) => safeCompressImage(f, 1000)));
                          const urls = results.filter((u): u is string => Boolean(u));
                          if (urls.length === 0) return;
                          updateDraft((d) => {
                            const existing = d.galleryItems || [];
                            const added = urls.map((url, idx) => ({
                              id: `gal_${Date.now()}_${idx}`,
                              url,
                              caption: '',
                              category: 'Floor',
                              order: existing.length + idx,
                              visible: true,
                            }));
                            return { ...d, galleryItems: [...existing, ...added] };
                          });
                        }}
                      />
                    </label>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-2">
                  {(draft.galleryItems || []).map((g: any, idx: number) => (
                    <div key={g.id} className="flex items-center gap-3 rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-2">
                      <input
                        type="checkbox"
                        checked={selectedGalleryIds.has(g.id)}
                        onChange={(e) => {
                          setSelectedGalleryIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(g.id);
                            else next.delete(g.id);
                            return next;
                          });
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setZoomImage({ url: g.url, title: g.caption || 'Gallery Photo', subtitle: g.category })}
                        className="shrink-0 overflow-hidden rounded hover:opacity-85"
                        title="View image"
                      >
                        <img src={g.url} alt="" className="h-10 w-10 rounded object-cover" />
                      </button>
                      <input
                        type="text"
                        disabled={isLocked}
                        value={g.caption}
                        placeholder="Caption"
                        onChange={(e) =>
                          updateDraft((d) => ({
                            ...d,
                            galleryItems: d.galleryItems.map((x: any, i: number) =>
                              i === idx ? { ...x, caption: e.target.value } : x
                            ),
                          }))
                        }
                        className="flex-1 rounded border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-2 py-1"
                      />
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => setEditGalleryTarget({ ...g, _idx: idx })}
                        className="text-[#D1F568] p-1 disabled:opacity-40"
                        title="Edit photo & details"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() =>
                          updateDraft((d) => ({
                            ...d,
                            galleryItems: d.galleryItems.filter((_: any, i: number) => i !== idx),
                          }))
                        }
                        className="text-rose-400 p-1 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step === 'about' && draft?.about && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#CDB4DB]">About Page CMS (Owner, Trainers &amp; Story)</h2>
                  <Link
                    href="/admin/about"
                    target="_blank"
                    className="rounded-lg border border-[#a64dff]/40 bg-[#a64dff]/15 px-2.5 py-1 text-[11px] font-semibold text-[#CDB4DB] hover:bg-[#a64dff] hover:text-white"
                  >
                    Open /admin/about ↗
                  </Link>
                </div>
                <AboutAdminEditor
                  draft={draft}
                  gymName={gymName}
                  disabled={isLocked}
                  updateDraft={updateDraft}
                />
              </div>
            )}

            {step === 'contact' && draft?.contact && (
              <div className="space-y-3 text-xs">
                <h2 className="text-sm font-semibold text-[#CDB4DB]">Contact, Timings &amp; Socials</h2>
                <input
                  type="text"
                  value={draft.contact.phone}
                  onChange={(e) => updateDraft((d) => ({ ...d, contact: { ...d.contact, phone: e.target.value } }))}
                  placeholder="Public phone"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2"
                />
                <input
                  type="text"
                  disabled={isLocked}
                  value={draft.contact.address}
                  onChange={(e) => updateDraft((d) => ({ ...d, contact: { ...d.contact, address: e.target.value } }))}
                  placeholder="Gym address"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2"
                />
                <div className="rounded-xl border border-[#CDB4DB]/[0.1] bg-[#0A1020] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#CDB4DB]">Google Maps Location (Click opens Google Maps)</span>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => {
                        if (typeof navigator === 'undefined' || !navigator.geolocation) {
                          toast({ title: 'Location unavailable in this browser', variant: 'error' });
                          return;
                        }
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            const url = `https://www.google.com/maps?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`;
                            updateDraft((d) => ({ ...d, socialLinks: { ...(d.socialLinks || {}), mapsUrl: url } }));
                            toast({ title: 'GPS map location set', variant: 'success' });
                          },
                          () => toast({ title: 'Please allow location access or paste a Google Maps URL', variant: 'error' })
                        );
                      }}
                      className="rounded-lg border border-[#D1F568]/40 bg-[#151F35] px-2.5 py-1 text-[11px] font-semibold text-[#D1F568] hover:bg-[#D1F568]/10 disabled:opacity-40"
                    >
                      Use Current GPS Location
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 items-center">
                    <input
                      type="url"
                      disabled={isLocked}
                      value={draft.socialLinks?.mapsUrl || ''}
                      onChange={(e) => updateDraft((d) => ({ ...d, socialLinks: { ...(d.socialLinks || {}), mapsUrl: e.target.value } }))}
                      placeholder="Paste Google Maps pin link (https://maps.google.com/?q=...)"
                      className="flex-1 min-w-[200px] rounded-lg border border-[#CDB4DB]/[0.1] bg-[#151F35] px-3 py-2 text-[#CDB4DB]"
                    />
                    <a
                      href={
                        safeHttpUrl(draft.socialLinks?.mapsUrl) ||
                        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(draft.contact.address || gymName || 'gym')}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg bg-[#D1F568] px-3 py-2 text-[11px] font-bold text-[#0A1020] hover:opacity-90"
                    >
                      {draft.socialLinks?.mapsUrl ? 'Open Saved Map ↗' : 'Pick on Google Maps ↗'}
                    </a>
                  </div>
                </div>
                <input
                  type="text"
                  disabled={isLocked}
                  value={draft.socialLinks?.whatsapp || ''}
                  onChange={(e) => updateDraft((d) => ({ ...d, socialLinks: { ...d.socialLinks, whatsapp: e.target.value } }))}
                  placeholder="WhatsApp number"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2"
                />
                <div className="space-y-1.5 pt-2">
                  <p className="font-semibold">Weekly Timings</p>
                  {(draft.timings || []).map((t: any, idx: number) => (
                    <div key={t.day} className="flex items-center justify-between gap-2">
                      <span className="w-20">{t.day}</span>
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={t.closed}
                          onChange={(e) =>
                            updateDraft((d) => ({
                              ...d,
                              timings: d.timings.map((x: any, i: number) => (i === idx ? { ...x, closed: e.target.checked } : x)),
                            }))
                          }
                        />
                        <span>Closed</span>
                      </label>
                      {!t.closed && (
                        <div className="flex gap-1">
                          <input
                            type="text"
                            value={t.open}
                            onChange={(e) =>
                              updateDraft((d) => ({
                                ...d,
                                timings: d.timings.map((x: any, i: number) => (i === idx ? { ...x, open: e.target.value } : x)),
                              }))
                            }
                            className="w-16 rounded border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-1.5 py-1"
                          />
                          <input
                            type="text"
                            value={t.close}
                            onChange={(e) =>
                              updateDraft((d) => ({
                                ...d,
                                timings: d.timings.map((x: any, i: number) => (i === idx ? { ...x, close: e.target.value } : x)),
                              }))
                            }
                            className="w-16 rounded border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-1.5 py-1"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step === 'seo' && draft?.seo && (
              <div className="space-y-3 text-xs">
                <h2 className="text-sm font-semibold text-[#CDB4DB]">SEO, Pages &amp; Custom Domain</h2>
                <input
                  type="text"
                  value={draft.seo.title}
                  onChange={(e) => updateDraft((d) => ({ ...d, seo: { ...d.seo, title: e.target.value } }))}
                  placeholder="SEO Page Title"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2"
                />
                <textarea
                  rows={2}
                  value={draft.seo.description}
                  onChange={(e) => updateDraft((d) => ({ ...d, seo: { ...d.seo, description: e.target.value } }))}
                  placeholder="Meta description"
                  className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2"
                />
                <div className="space-y-1.5 pt-2">
                  <p className="font-semibold">Pages On / Off</p>
                  <div className="flex flex-wrap gap-3">
                    {(['home', 'machines', 'gallery', 'about', 'contact'] as const).map((pk) => (
                      <label key={pk} className="flex items-center gap-1.5 capitalize">
                        <input
                          type="checkbox"
                          checked={draft.pages?.[pk] !== false}
                          onChange={(e) =>
                            updateDraft((d) => ({ ...d, pages: { ...d.pages, [pk]: e.target.checked } }))
                          }
                        />
                        <span>{pk}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-2 pt-2 border-t border-[#CDB4DB]/[0.08]">
                  <p className="font-semibold">Custom Domain (point CNAME to your SaaS host)</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customDomain}
                      onChange={(e) => setCustomDomain(e.target.value)}
                      placeholder="rahulfitness.in"
                      className="flex-1 rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!customDomain.trim()) return;
                        try {
                          await apiFetch('/website/verify-domain', {
                            method: 'POST',
                            body: JSON.stringify({ domain: customDomain.trim() }),
                          });
                          setDomainVerified(true);
                          toast({ title: 'Domain verified', variant: 'success' });
                        } catch (err) {
                          toast({
                            title: 'Domain verification failed',
                            description: err instanceof ApiError ? err.message : undefined,
                            variant: 'error',
                          });
                        }
                      }}
                      className="rounded-lg bg-[#D1F568] px-3 py-2 font-semibold text-[#0A1020]"
                    >
                      Verify
                    </button>
                  </div>
                  {domainVerified && <p className="text-[#D1F568]">Domain verified for {customDomain}</p>}
                </div>
              </div>
            )}

            {step === 'publish' && (
              <div className="space-y-4 text-xs">
                <h2 className="text-sm font-semibold text-[#CDB4DB]">Publish &amp; Live Link</h2>
                <div className="rounded-xl border border-[#a64dff]/35 bg-[#151F35] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#CDB4DB]">
                      6-Digit Lifetime Gym Code (Required to Publish)
                    </span>
                    {assignedGymCode && (
                      <span className="rounded-full bg-[#D1F568]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#D1F568]">
                        Assigned: {assignedGymCode} (Locked)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#8996AD]">
                    {assignedGymCode
                      ? 'Your website data is strictly isolated to this 6-digit Gym Code. Re-enter the assigned 6-digit code below to confirm publish. It can never change in lifetime.'
                      : 'Enter a unique 6-digit Gym Code for this gym. Once published, it locks permanently for lifetime and isolates this gym data.'}
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    disabled={isLocked}
                    value={publishGymCode}
                    onChange={(e) => setPublishGymCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit Gym Code (e.g. 482910)"
                    className="w-full rounded-lg border border-[#CDB4DB]/[0.14] bg-[#0A1020] px-3 py-2 font-mono text-sm tracking-[0.25em] text-[#D1F568]"
                  />
                </div>
                <div className="rounded-xl border border-[#CDB4DB]/[0.08] bg-[#151F35] p-4 space-y-2">
                  <p>Status: <strong className={isPublished ? 'text-[#D1F568]' : 'text-amber-300'}>{isPublished ? 'Published (LIVE)' : 'Draft only'}</strong></p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 truncate rounded bg-[#0A1020] px-2.5 py-1.5 text-[#CDB4DB]">{liveUrl}</code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(liveUrl);
                        toast({ title: 'Live URL copied', variant: 'success' });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CDB4DB]/[0.12] px-2.5 py-1.5"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={publishing || !isWbEnabled('wbPublish')}
                    onClick={handlePublish}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#D1F568] px-4 py-2 font-semibold text-[#0A1020] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Publish Changes</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRevert}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CDB4DB]/[0.12] px-3 py-2 text-[#CDB4DB]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Revert to Last Published</span>
                  </button>
                </div>
              </div>
            )}
            {!isLocked && (
              <div className="sticky bottom-2 z-20 flex items-center justify-between gap-2 rounded-xl border border-[#ffc8dd]/30 bg-[#151F35]/95 px-3 py-2.5 backdrop-blur-md shadow-lg">
                <span className="text-[11px] text-[#8996AD]">
                  {hasUnsaved ? 'You have unsaved edits' : 'All changes saved'}
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveDraft(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffc8dd] px-3.5 py-1.5 text-xs font-bold text-[#0A1020] hover:opacity-95 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Wide Full-Screen Live Preview */}
        <div className={`xl:col-span-8 space-y-3 ${mobilePane === 'editor' ? 'hidden xl:block' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#151F35] px-4 py-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(['home', 'machines', 'gallery', 'about', 'contact'] as const).map((pk) => (
                <button
                  key={pk}
                  type="button"
                  onClick={() => setPreviewPage(pk)}
                  className={`rounded-lg px-2.5 py-1 text-xs capitalize ${
                    previewPage === pk ? 'bg-[#ffc8dd] text-[#0A1020] font-semibold' : 'text-[#8996AD]'
                  }`}
                >
                  {pk}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setAutoFitDevice((v) => !v)}
                className={`mr-1 rounded-lg px-2 py-1 text-[10px] font-semibold border transition ${
                  autoFitDevice
                    ? 'border-[#D1F568]/50 bg-[#D1F568]/15 text-[#D1F568]'
                    : 'border-[#CDB4DB]/15 text-[#8996AD]'
                }`}
                title="Automatically match your screen size"
              >
                Auto
              </button>
              {([
                ['desktop', Monitor],
                ['tablet', Tablet],
                ['mobile', Smartphone],
              ] as const).map(([dev, Icon]) => (
                <button
                  key={dev}
                  type="button"
                  onClick={() => {
                    setAutoFitDevice(false);
                    setPreviewDevice(dev);
                  }}
                  className={`rounded-lg p-1.5 ${
                    previewDevice === dev ? 'bg-[#D1F568] text-[#0A1020]' : 'text-[#8996AD]'
                  }`}
                  aria-label={`${dev} preview`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-center rounded-2xl border border-[#CDB4DB]/[0.08] bg-[#0A1020] p-2 sm:p-3 overflow-hidden">
            <div
              data-preview-device={previewDevice}
              className={`max-h-[min(74dvh,calc(100dvh-210px))] overflow-y-auto overflow-x-clip rounded-xl border border-[#CDB4DB]/[0.1] transition-all ${
                previewDevice === 'desktop'
                  ? 'w-full'
                  : previewDevice === 'tablet'
                    ? 'w-[min(100%,48rem)]'
                    : 'w-[min(100%,24.375rem)]'
              }`}
            >
              {previewData && (
                <ActiveTemplate
                  data={previewData}
                  page={previewPage}
                  basePath={`/site/${gymSlug}`}
                  isPreview
                  selectedElement={selectedElement}
                  onSelectElement={(el) => {
                    setSelectedElement(el);
                    setSelectedStickerId(null);
                    setStep('home');
                  }}
                  onUpdateElementTransform={handleElementTransform}
                  selectedStickerId={selectedStickerId}
                  onSelectSticker={(id) => {
                    setSelectedStickerId(id);
                    setStep('home');
                  }}
                  onUpdateSticker={handleUpdateSticker}
                  onDeleteSticker={handleDeleteSticker}
                  onDoubleClickArea={handleDoubleClickArea}
                  onNavigatePage={(pk) => setPreviewPage(pk)}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteMachineTarget)}
        onClose={() => setDeleteMachineTarget(null)}
        onConfirm={async () => {
          if (!deleteMachineTarget) return;
          const target = deleteMachineTarget;
          try {
            await apiFetch(`/website/machines/${target.id}`, { method: 'DELETE' });
            setMachines((prev) => prev.filter((m) => m.id !== target.id));
            setDeleteMachineTarget(null);
            toast({ title: `Deleted ${target.name}`, variant: 'info' });
          } catch (err) {
            toast({
              title: 'Failed to delete machine',
              description: err instanceof ApiError ? err.message : undefined,
              variant: 'error',
            });
          }
        }}
        title="Delete machine"
        description={deleteMachineTarget ? `Remove "${deleteMachineTarget.name}" from your gym website?` : ''}
        confirmLabel="Delete"
      />

      {/* Edit Machine Modal */}
      {editMachineTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setEditMachineTarget(null)}>
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#CDB4DB]/[0.12] bg-[#1B2942] p-5 space-y-3 text-xs" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#CDB4DB]">Edit Machine</h3>
              <button type="button" onClick={() => setEditMachineTarget(null)} className="text-[#8996AD] hover:text-[#CDB4DB]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              value={editMachineTarget.name}
              onChange={(e) => setEditMachineTarget({ ...editMachineTarget, name: e.target.value })}
              placeholder="Machine name"
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={editMachineTarget.category}
                onChange={(e) => setEditMachineTarget({ ...editMachineTarget, category: e.target.value })}
                placeholder="Category"
                className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
              />
              <input
                type="text"
                value={editMachineTarget.muscleGroup}
                onChange={(e) => setEditMachineTarget({ ...editMachineTarget, muscleGroup: e.target.value })}
                placeholder="Body part"
                className="rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
              />
            </div>
            <textarea
              rows={2}
              value={editMachineTarget.description || ''}
              onChange={(e) => setEditMachineTarget({ ...editMachineTarget, description: e.target.value })}
              placeholder="Description"
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
            />
            <div className="flex items-center gap-3">
              {editMachineTarget.image && (
                <img src={editMachineTarget.image} alt="" className="h-14 w-14 rounded-lg object-cover border border-[#CDB4DB]/[0.12]" />
              )}
              <label className="cursor-pointer rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-3 py-2 text-[#CDB4DB]">
                <span>Replace photo</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    const img = await safeCompressImage(f, 800);
                    if (!img) return;
                    setEditMachineTarget((prev) => (prev ? { ...prev, image: img } : prev));
                  }}
                />
              </label>
              {editMachineTarget.image && (
                <button
                  type="button"
                  onClick={() => setEditMachineTarget({ ...editMachineTarget, image: '' })}
                  className="text-rose-400 hover:underline"
                >
                  Remove photo
                </button>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditMachineTarget(null)} className="rounded-lg border border-[#CDB4DB]/[0.12] px-3 py-1.5 text-[#8996AD]">
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await apiFetch<{ machine: PublicMachineItem }>(`/website/machines/${editMachineTarget.id}`, {
                      method: 'PUT',
                      body: JSON.stringify({
                        name: editMachineTarget.name,
                        category: editMachineTarget.category,
                        muscleGroup: editMachineTarget.muscleGroup,
                        description: editMachineTarget.description,
                        image: editMachineTarget.image,
                      }),
                    });
                    setMachines((prev) => prev.map((x) => (x.id === res.machine.id ? res.machine : x)));
                    setEditMachineTarget(null);
                    toast({ title: 'Machine updated', variant: 'success' });
                  } catch (err) {
                    toast({
                      title: 'Failed to update machine',
                      description: err instanceof ApiError ? err.message : undefined,
                      variant: 'error',
                    });
                  }
                }}
                className="rounded-lg bg-[#D1F568] px-4 py-1.5 font-semibold text-[#0A1020]"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Gallery Modal */}
      {editGalleryTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setEditGalleryTarget(null)}>
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#CDB4DB]/[0.12] bg-[#1B2942] p-5 space-y-3 text-xs" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#CDB4DB]">Edit Gallery Item</h3>
              <button type="button" onClick={() => setEditGalleryTarget(null)} className="text-[#8996AD] hover:text-[#CDB4DB]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <img src={editGalleryTarget.url} alt="" className="h-40 w-full rounded-xl object-cover" />
            <input
              type="text"
              value={editGalleryTarget.caption || ''}
              onChange={(e) => setEditGalleryTarget({ ...editGalleryTarget, caption: e.target.value })}
              placeholder="Caption"
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
            />
            <input
              type="text"
              value={editGalleryTarget.category || ''}
              onChange={(e) => setEditGalleryTarget({ ...editGalleryTarget, category: e.target.value })}
              placeholder="Category (e.g. Floor, Cardio, Events)"
              className="w-full rounded-lg border border-[#CDB4DB]/[0.08] bg-[#0A1020] px-3 py-2 text-[#CDB4DB]"
            />
            <div className="flex items-center justify-between pt-2">
              <label className="cursor-pointer rounded-lg border border-[#CDB4DB]/[0.12] bg-[#151F35] px-3 py-1.5 text-[#CDB4DB]">
                <span>Replace image</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    const url = await safeCompressImage(f, 1000);
                    if (!url) return;
                    setEditGalleryTarget((prev: any) => (prev ? { ...prev, url } : prev));
                  }}
                />
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditGalleryTarget(null)} className="rounded-lg border border-[#CDB4DB]/[0.12] px-3 py-1.5 text-[#8996AD]">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateDraft((d) => ({
                      ...d,
                      galleryItems: (d.galleryItems || []).map((x: any, i: number) =>
                        i === editGalleryTarget._idx
                          ? { ...x, url: editGalleryTarget.url, caption: editGalleryTarget.caption, category: editGalleryTarget.category }
                          : x
                      ),
                    }));
                    setEditGalleryTarget(null);
                    toast({ title: 'Gallery item updated (save draft to persist)', variant: 'success' });
                  }}
                  className="rounded-lg bg-[#D1F568] px-4 py-1.5 font-semibold text-[#0A1020]"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Image Enlarge Lightbox */}
      {zoomImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setZoomImage(null)}>
          <div className="relative max-w-2xl w-full rounded-2xl border border-[#CDB4DB]/[0.15] bg-[#151F35] p-4 space-y-2" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setZoomImage(null)} className="absolute right-3 top-3 rounded-full bg-[#0A1020]/80 p-1.5 text-[#CDB4DB]">
              <X className="h-4 w-4" />
            </button>
            <img src={zoomImage.url} alt={zoomImage.title} className="max-h-[68vh] w-full rounded-xl object-contain" />
            <p className="text-sm font-semibold text-[#CDB4DB]">{zoomImage.title}</p>
            {zoomImage.subtitle && <p className="text-xs text-[#8996AD]">{zoomImage.subtitle}</p>}
          </div>
        </div>
      )}
      {/* Full-Screen Preview Modal (shows latest draft changes with Back to Editor button) */}
      {fullPreviewOpen && previewData && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#0A1020]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CDB4DB]/[0.1] bg-[#151F35] px-4 py-2.5">
            <button
              type="button"
              onClick={() => setFullPreviewOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffc8dd] px-3.5 py-1.5 text-xs font-semibold text-[#0A1020]"
            >
              <span>← Back to Editor</span>
            </button>
            <div className="flex flex-wrap gap-1.5">
              {(['home', 'machines', 'gallery', 'about', 'contact'] as const).map((pk) => (
                <button
                  key={pk}
                  type="button"
                  onClick={() => setPreviewPage(pk)}
                  className={`rounded-lg px-3 py-1 text-xs capitalize ${
                    previewPage === pk ? 'bg-[#D1F568] text-[#0A1020] font-semibold' : 'text-[#CDB4DB] hover:bg-[#1B2942]'
                  }`}
                >
                  {pk}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              {([
                ['desktop', Monitor],
                ['tablet', Tablet],
                ['mobile', Smartphone],
              ] as const).map(([dev, Icon]) => (
                <button
                  key={dev}
                  type="button"
                  onClick={() => {
                    setAutoFitDevice(false);
                    setPreviewDevice(dev);
                  }}
                  className={`rounded-lg p-1.5 ${
                    previewDevice === dev ? 'bg-[#D1F568] text-[#0A1020]' : 'text-[#8996AD]'
                  }`}
                  aria-label={`${dev} full preview`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto bg-[#0A1020] p-2 sm:p-4 flex justify-center">
            <div
              data-preview-device={previewDevice}
              className={`min-h-full overflow-x-clip rounded-xl border border-[#CDB4DB]/[0.12] transition-all ${
                previewDevice === 'desktop'
                  ? 'w-full'
                  : previewDevice === 'tablet'
                    ? 'w-[min(100%,48rem)]'
                    : 'w-[min(100%,24.375rem)]'
              }`}
            >
              <ActiveTemplate
                data={previewData}
                page={previewPage}
                basePath={`/site/${gymSlug}`}
                isPreview
                selectedElement={selectedElement}
                onSelectElement={(el) => {
                  setSelectedElement(el);
                  setSelectedStickerId(null);
                }}
                onUpdateElementTransform={handleElementTransform}
                selectedStickerId={selectedStickerId}
                onSelectSticker={(id) => setSelectedStickerId(id)}
                onUpdateSticker={handleUpdateSticker}
                onDeleteSticker={handleDeleteSticker}
                onDoubleClickArea={handleDoubleClickArea}
                onNavigatePage={(pk) => setPreviewPage(pk)}
              />
            </div>
          </div>
        </div>
      )}
      {/* Double-Click Quick Edit Modal */}
      {quickEditArea && draft && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setQuickEditArea(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#CDB4DB]/20 bg-[#151F35] p-5 text-xs text-[#CDB4DB] shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#D1F568]">
                {quickEditArea.startsWith('sticker:')
                  ? 'Edit Shape / Sticker'
                  : quickEditArea.startsWith('block:')
                    ? 'Edit or Remove Text Block'
                    : `Quick Edit: ${quickEditArea}`}
              </h3>
              <button
                type="button"
                onClick={() => setQuickEditArea(null)}
                className="rounded-lg border border-[#CDB4DB]/15 px-2 py-1 text-[#8996AD] hover:text-[#CDB4DB]"
              >
                Close
              </button>
            </div>

            {quickEditArea === 'headline' && (
              <label className="block space-y-1">
                <span className="text-[#8996AD]">Hero Headline</span>
                <textarea
                  rows={2}
                  value={draft.hero?.title || ''}
                  onChange={(e) =>
                    updateDraft((d) => ({ ...d, hero: { ...(d.hero || {}), title: e.target.value } }))
                  }
                  className="w-full rounded-xl border border-[#CDB4DB]/15 bg-[#0A1020] p-2.5 text-sm text-[#CDB4DB]"
                />
              </label>
            )}

            {quickEditArea === 'subtitle' && (
              <label className="block space-y-1">
                <span className="text-[#8996AD]">Hero Subtitle</span>
                <textarea
                  rows={3}
                  value={draft.hero?.subtitle || ''}
                  onChange={(e) =>
                    updateDraft((d) => ({ ...d, hero: { ...(d.hero || {}), subtitle: e.target.value } }))
                  }
                  className="w-full rounded-xl border border-[#CDB4DB]/15 bg-[#0A1020] p-2.5 text-sm text-[#CDB4DB]"
                />
              </label>
            )}

            {quickEditArea === 'cta' && (
              <label className="block space-y-1">
                <span className="text-[#8996AD]">CTA Button Text</span>
                <input
                  type="text"
                  value={draft.hero?.ctaText || ''}
                  onChange={(e) =>
                    updateDraft((d) => ({ ...d, hero: { ...(d.hero || {}), ctaText: e.target.value } }))
                  }
                  className="w-full rounded-xl border border-[#CDB4DB]/15 bg-[#0A1020] p-2.5 text-sm text-[#CDB4DB]"
                />
              </label>
            )}

            {quickEditArea === 'phone' && (
              <label className="block space-y-1">
                <span className="text-[#8996AD]">Contact Phone</span>
                <input
                  type="text"
                  value={draft.contact?.phone || ''}
                  onChange={(e) =>
                    updateDraft((d) => ({ ...d, contact: { ...(d.contact || {}), phone: e.target.value } }))
                  }
                  className="w-full rounded-xl border border-[#CDB4DB]/15 bg-[#0A1020] p-2.5 text-sm text-[#CDB4DB]"
                />
              </label>
            )}

            {quickEditArea.startsWith('sticker:') &&
              (() => {
                const sid = quickEditArea.slice('sticker:'.length);
                const st = (draft.hero?.stickers || []).find((x: HeroStickerItem) => x.id === sid);
                if (!st) return <p className="text-[#8996AD]">Sticker removed.</p>;
                return (
                  <div className="space-y-3">
                    {['badge', 'rect', 'rounded-rect', 'check-badge', 'text-box'].includes(st.kind) && (
                      <label className="block space-y-1">
                        <span className="text-[#8996AD]">Text / Label</span>
                        <input
                          type="text"
                          value={st.label || ''}
                          onChange={(e) => handleUpdateSticker(st.id, { label: e.target.value })}
                          className="w-full rounded-xl border border-[#CDB4DB]/15 bg-[#0A1020] p-2 text-xs text-[#CDB4DB]"
                        />
                      </label>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-[#8996AD]">Size: {Math.round((st.scale || 1) * 100)}%</span>
                        <input
                          type="range"
                          min={0.4}
                          max={3}
                          step={0.05}
                          value={st.scale || 1}
                          onChange={(e) => handleUpdateSticker(st.id, { scale: Number(e.target.value) })}
                          className="w-full accent-[#D1F568]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[#8996AD]">Color</span>
                        <input
                          type="color"
                          value={st.color || '#D1F568'}
                          onChange={(e) => handleUpdateSticker(st.id, { color: e.target.value })}
                          className="h-9 w-full cursor-pointer rounded border border-[#CDB4DB]/15 bg-[#0A1020]"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSticker(st.id)}
                      className="w-full rounded-xl border border-rose-500/40 bg-rose-500/15 py-2 font-semibold text-rose-300"
                    >
                      Remove This Shape / Sticker
                    </button>
                  </div>
                );
              })()}

            {quickEditArea.startsWith('block:') &&
              (() => {
                const rest = quickEditArea.slice('block:'.length);
                const colonIdx = rest.indexOf(':');
                const blockKey = colonIdx >= 0 ? rest.slice(0, colonIdx) : rest;
                const fallbackVal = colonIdx >= 0 ? rest.slice(colonIdx + 1) : '';
                const curVal = draft.customTexts?.[blockKey] !== undefined ? draft.customTexts[blockKey] : fallbackVal;
                return (
                  <div className="space-y-3">
                    <label className="block space-y-1">
                      <span className="text-[#8996AD]">Edit Text</span>
                      <textarea
                        rows={3}
                        value={curVal}
                        onChange={(e) =>
                          updateDraft((d) => ({
                            ...d,
                            customTexts: { ...(d.customTexts || {}), [blockKey]: e.target.value },
                          }))
                        }
                        className="w-full rounded-xl border border-[#CDB4DB]/15 bg-[#0A1020] p-2.5 text-sm text-[#CDB4DB]"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-[#8996AD]">
                          Size: {Math.round((draft.customStyles?.[blockKey]?.scale ?? 1) * 100)}%
                        </span>
                        <input
                          type="range"
                          min={0.6}
                          max={2.0}
                          step={0.05}
                          value={draft.customStyles?.[blockKey]?.scale ?? 1}
                          onChange={(e) =>
                            updateDraft((d) => ({
                              ...d,
                              customStyles: {
                                ...(d.customStyles || {}),
                                [blockKey]: {
                                  ...(d.customStyles?.[blockKey] || {}),
                                  scale: Number(e.target.value),
                                },
                              },
                            }))
                          }
                          className="w-full accent-[#D1F568]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[#8996AD]">Text Color</span>
                        <input
                          type="color"
                          value={draft.customStyles?.[blockKey]?.color || '#FFFFFF'}
                          onChange={(e) =>
                            updateDraft((d) => ({
                              ...d,
                              customStyles: {
                                ...(d.customStyles || {}),
                                [blockKey]: {
                                  ...(d.customStyles?.[blockKey] || {}),
                                  color: e.target.value,
                                },
                              },
                            }))
                          }
                          className="h-9 w-full cursor-pointer rounded border border-[#CDB4DB]/15 bg-[#0A1020]"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        updateDraft((d) => ({
                          ...d,
                          hiddenBlocks: Array.from(new Set([...(d.hiddenBlocks || []), blockKey])),
                        }));
                        setQuickEditArea(null);
                      }}
                      className="w-full rounded-xl border border-rose-500/40 bg-rose-500/15 py-2 font-semibold text-rose-300"
                    >
                      Delete / Remove This Element
                    </button>
                  </div>
                );
              })()}

            {!quickEditArea.startsWith('sticker:') && !quickEditArea.startsWith('block:') && (
              <div className="grid grid-cols-2 gap-3 border-t border-[#CDB4DB]/10 pt-3">
                <label className="block space-y-1">
                  <span className="text-[#8996AD]">
                    Size ({Math.round((draft.hero?.layout?.[quickEditArea]?.scale ?? 1) * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={0.65}
                    max={1.85}
                    step={0.05}
                    value={draft.hero?.layout?.[quickEditArea]?.scale ?? 1}
                    onChange={(e) =>
                      handleElementTransform(quickEditArea as HeroElementKey, { scale: Number(e.target.value) })
                    }
                    className="w-full accent-[#D1F568]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[#8996AD]">Color</span>
                  <input
                    type="color"
                    value={draft.hero?.layout?.[quickEditArea]?.color || '#FFFFFF'}
                    onChange={(e) =>
                      handleElementTransform(quickEditArea as HeroElementKey, { color: e.target.value })
                    }
                    className="h-9 w-full cursor-pointer rounded border border-[#CDB4DB]/15 bg-[#0A1020]"
                  />
                </label>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  await handleSaveDraft(false);
                  setQuickEditArea(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffc8dd] px-4 py-2 font-bold text-[#0A1020]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        </div>
      )}
      </main>
        </>
      )}
      </div>
    </>
  );
}
