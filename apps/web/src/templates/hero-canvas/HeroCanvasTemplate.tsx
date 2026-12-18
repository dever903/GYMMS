'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUp,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Crown,
  Dumbbell,
  Flame,
  Heart,
  Mail,
  MapPin,
  Phone,
  RotateCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Users,
  Utensils,
  X,
  Zap,
} from 'lucide-react';
import { FONT_PAIR_MAP, HeroElementKey, HeroElementTransform, HeroStickerItem, TemplateProps, WebsitePageKey } from '@/lib/website-types';
import { SiteThemeProvider } from '@/components/site/SiteThemeProvider';
import { SiteEnquiryForm } from '@/components/site/SiteEnquiryForm';
import { SiteGalleryLightbox } from '@/components/site/SiteGalleryLightbox';
import { SiteMachinesGrid } from '@/components/site/SiteMachinesGrid';
import { LuxuryMobileBottomHeader, LuxurySiteHeader } from '@/components/site/LuxurySiteHeader';
import LuxurySiteFooter, { safeHttpUrl } from '@/components/site/LuxurySiteFooter';
import { RoyalAboutView } from '@/components/site/RoyalAboutView';

interface CanvasSpec {
  canvasUrl: string;
  textSide: 'left' | 'right';
  boxLeft: string;
  boxTop: string;
  boxWidth: string;
  lightCanvas?: boolean;
  ctaVariant: 'skew' | 'pill' | 'rect' | 'gradient';
  italicHeadline?: boolean;
  gradientHeadline?: boolean;
  bothLinesPrimary?: boolean;
  line1Primary?: boolean;
  verticalOutlineWord?: string;
}

const CANVAS_SPECS: Record<string, CanvasSpec> = {
  'violet-bike': { canvasUrl: '/hero-canvases/violet-bike.png', textSide: 'left', boxLeft: '5%', boxTop: '20%', boxWidth: '38%', ctaVariant: 'skew', italicHeadline: true },
  'violet-kettlebell': { canvasUrl: '/hero-canvases/violet-kettlebell.png', textSide: 'left', boxLeft: '5%', boxTop: '20%', boxWidth: '42%', ctaVariant: 'skew', italicHeadline: true },
  'violet-box-squat': { canvasUrl: '/hero-canvases/violet-box-squat.png', textSide: 'left', boxLeft: '6%', boxTop: '20%', boxWidth: '38%', ctaVariant: 'skew', italicHeadline: true },
  'violet-barbell-squat': { canvasUrl: '/hero-canvases/violet-barbell-squat.png', textSide: 'left', boxLeft: '5%', boxTop: '20%', boxWidth: '38%', ctaVariant: 'skew', italicHeadline: true },
  'magenta-amber-split': { canvasUrl: '/hero-canvases/magenta-amber-split.png', textSide: 'left', boxLeft: '5%', boxTop: '20%', boxWidth: '43%', ctaVariant: 'gradient', gradientHeadline: true },
  'hot-pink-kettlebell': { canvasUrl: '/hero-canvases/hot-pink-kettlebell.png', textSide: 'right', boxLeft: '50%', boxTop: '22%', boxWidth: '44%', ctaVariant: 'pill', line1Primary: true },
  'acid-lime-athlete': { canvasUrl: '/hero-canvases/acid-lime-athlete.png', textSide: 'left', boxLeft: '5%', boxTop: '22%', boxWidth: '42%', ctaVariant: 'pill', line1Primary: true },
  'crimson-grunge': { canvasUrl: '/hero-canvases/crimson-grunge.png', textSide: 'right', boxLeft: '48%', boxTop: '22%', boxWidth: '45%', ctaVariant: 'rect' },
  'emerald-cream-band': { canvasUrl: '/hero-canvases/emerald-cream-band.png', textSide: 'right', boxLeft: '49%', boxTop: '34%', boxWidth: '44%', ctaVariant: 'rect', bothLinesPrimary: true, verticalOutlineWord: 'STRONG' },
  'cyan-emerald-ring': { canvasUrl: '/hero-canvases/cyan-emerald-ring.png', textSide: 'left', boxLeft: '6%', boxTop: '20%', boxWidth: '44%', ctaVariant: 'gradient' },
  'purple-barbell-slash': { canvasUrl: '/hero-canvases/purple-barbell-slash.png', textSide: 'left', boxLeft: '5%', boxTop: '20%', boxWidth: '38%', ctaVariant: 'pill', italicHeadline: true, line1Primary: true },
  'volt-lime-halftone': { canvasUrl: '/hero-canvases/volt-lime-halftone.png', textSide: 'right', boxLeft: '44%', boxTop: '22%', boxWidth: '48%', ctaVariant: 'pill' },
  'green-brush-right': { canvasUrl: '/hero-canvases/green-brush-right.png', textSide: 'right', boxLeft: '60%', boxTop: '16%', boxWidth: '36%', lightCanvas: true, ctaVariant: 'rect' },
  'green-bench-left': { canvasUrl: '/hero-canvases/green-bench-left.png', textSide: 'left', boxLeft: '5%', boxTop: '18%', boxWidth: '38%', lightCanvas: true, ctaVariant: 'pill' },
};

const NAV: Array<{ key: WebsitePageKey; label: string; suffix: string }> = [
  { key: 'home', label: 'HOME', suffix: '' },
  { key: 'machines', label: 'MACHINES', suffix: '/machines' },
  { key: 'gallery', label: 'GALLERY', suffix: '/gallery' },
  { key: 'about', label: 'ABOUT', suffix: '/about' },
  { key: 'contact', label: 'CONTACT', suffix: '/contact' },
];

const FAQS = [
  { q: 'Can I book a free trial before joining?', a: 'Yes! You can book a complimentary 1-day trial session using the enquiry form or WhatsApp button.' },
  { q: 'What are the gym opening hours?', a: 'We operate early morning to late night on weekdays and Saturdays, with dedicated morning hours on Sundays.' },
  { q: 'Do you provide personal training and diet plans?', a: 'Yes, certified personal trainers and customized nutrition guidance are available across all goal tracks.' },
  { q: 'Are beginners welcome?', a: 'Absolutely. Every new member receives an onboarding floor orientation and form check.' },
  { q: 'What membership plans are available?', a: 'We offer flexible Monthly, Quarterly, and Annual memberships with zero hidden charges.' },
  { q: 'Are lockers and showers available?', a: 'Yes, hygienic changing rooms, lockers, and shower facilities are included for all members.' },
  { q: 'Can I freeze or pause my membership while travelling?', a: 'Yes, long-term memberships include freeze options subject to prior notice at the front desk.' },
  { q: 'How often is equipment sanitized and maintained?', a: 'All machines are sanitized multiple times daily and inspected weekly for smooth cable and bearing performance.' },
];

function isLightHex(hex?: string): boolean {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

function splitHeadline(raw: string): [string, string] {
  const clean = (raw || 'TRAIN\nYOUR BODY').trim();
  if (clean.includes('\n')) {
    const [a, ...rest] = clean.split('\n');
    return [a.trim(), rest.join(' ').trim()];
  }
  const words = clean.split(/\s+/);
  if (words.length <= 1) return [clean, ''];
  if (words.length === 2) return [words[0], words[1]];
  const cut = Math.ceil(words.length / 2);
  return [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
}

function BrandSvgMark() {
  return (
    <svg viewBox="0 0 40 40" className="h-9 w-9 shrink-0" aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" rx="8" fill="var(--site-primary)" fillOpacity="0.14" stroke="var(--site-primary)" strokeWidth="1.5" />
      <path d="M10 20h20M14 13v14M26 13v14M11 16v8M29 16v8" stroke="var(--site-primary)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function renderStickerVisual(st: HeroStickerItem) {
  const color = st.color || 'var(--site-primary)';
  const iconStyle: React.CSSProperties = { color, width: 'clamp(1.75rem, 4cqw, 3.5rem)', height: 'clamp(1.75rem, 4cqw, 3.5rem)' };
  switch (st.kind) {
    case 'star':
      return <Star style={iconStyle} fill={color} />;
    case 'flame':
      return <Flame style={iconStyle} fill={color} />;
    case 'dumbbell':
      return <Dumbbell style={iconStyle} />;
    case 'zap':
      return <Zap style={iconStyle} fill={color} />;
    case 'award':
      return <Award style={iconStyle} />;
    case 'trophy':
      return <Trophy style={iconStyle} />;
    case 'heart':
      return <Heart style={iconStyle} fill={color} />;
    case 'shield':
      return <Shield style={iconStyle} />;
    case 'crown':
      return <Crown style={iconStyle} fill={color} />;
    case 'arrow-down':
      return <ChevronDown style={iconStyle} strokeWidth={3} />;
    case 'circle':
      return (
        <span
          className="block rounded-full"
          style={{ width: 'clamp(2.5rem, 6cqw, 5.5rem)', height: 'clamp(2.5rem, 6cqw, 5.5rem)', backgroundColor: color }}
        />
      );
    case 'ring':
      return (
        <span
          className="block rounded-full"
          style={{
            width: 'clamp(3rem, 7cqw, 6.5rem)',
            height: 'clamp(3rem, 7cqw, 6.5rem)',
            border: `clamp(3px, 0.5cqw, 6px) solid ${color}`,
          }}
        />
      );
    case 'slash':
      return (
        <span
          className="block rounded-sm"
          style={{
            width: 'clamp(0.45rem, 0.9cqw, 0.9rem)',
            height: 'clamp(3rem, 7cqw, 6.5rem)',
            backgroundColor: color,
            transform: 'skewX(-18deg)',
          }}
        />
      );
    case 'badge':
      return (
        <span
          className="inline-flex items-center justify-center rounded-full px-3 py-1 font-extrabold uppercase tracking-wider shadow-md whitespace-nowrap"
          style={{
            backgroundColor: color,
            color: isLightHex(color) ? '#0A1020' : '#FFFFFF',
            fontSize: 'clamp(0.65rem, 1cqw, 0.9rem)',
          }}
        >
          {st.label?.trim() || 'PRO GYM'}
        </span>
      );
    case 'rect':
      return (
        <span
          className="inline-flex min-w-[4.5rem] min-h-[2.4rem] items-center justify-center border-2 px-3 py-1.5 font-bold uppercase tracking-wide shadow-sm"
          style={{
            borderColor: color,
            backgroundColor: 'color-mix(in srgb, ' + color + ' 16%, transparent)',
            color: '#F8FAFC',
            fontSize: 'clamp(0.65rem, 1cqw, 0.9rem)',
          }}
        >
          {st.label?.trim() || ''}
        </span>
      );
    case 'rounded-rect':
      return (
        <span
          className="inline-flex min-w-[4.5rem] min-h-[2.4rem] items-center justify-center rounded-xl border-2 px-3.5 py-1.5 font-bold uppercase tracking-wide shadow-sm"
          style={{
            borderColor: color,
            backgroundColor: 'color-mix(in srgb, ' + color + ' 16%, transparent)',
            color: '#F8FAFC',
            fontSize: 'clamp(0.65rem, 1cqw, 0.9rem)',
          }}
        >
          {st.label?.trim() || ''}
        </span>
      );
    case 'check':
      return (
        <span
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-md"
          style={{ borderColor: color, backgroundColor: 'color-mix(in srgb, ' + color + ' 20%, #0A1020)', color }}
        >
          <Check className="h-5 w-5" strokeWidth={3} />
        </span>
      );
    case 'check-badge':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full border bg-[#0A1020]/90 px-3 py-1.5 font-semibold shadow-md whitespace-nowrap"
          style={{
            borderColor: color,
            color: '#F8FAFC',
            fontSize: 'clamp(0.65rem, 1cqw, 0.88rem)',
          }}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color }} />
          <span>{st.label?.trim() || 'Certified Feature'}</span>
        </span>
      );
    case ('text' as HeroStickerItem['kind']):
    case 'text-box':
      return (
        <span
          className="inline-block rounded-lg bg-[#0A1020]/75 px-3 py-1.5 font-bold backdrop-blur-sm shadow-sm"
          style={{
            color: color || '#FFFFFF',
            fontSize: 'clamp(0.75rem, 1.35cqw, 1.25rem)',
            lineHeight: 1.25,
          }}
        >
          {st.label?.trim() || 'Custom Image Text'}
        </span>
      );
    default:
      return <Star style={iconStyle} />;
  }
}

export function HeroCanvasTemplate({
  data,
  page,
  basePath,
  isPreview,
  selectedElement,
  onSelectElement,
  onUpdateElementTransform,
  selectedStickerId,
  onSelectSticker,
  onUpdateSticker,
  onDeleteSticker,
  onDoubleClickArea,
  onNavigatePage,
}: TemplateProps) {
  const { gymProfile, websiteConfig, plans, trainers, machines, gallery, testimonials } = data;
  const { theme, hero, about, timings, contact, socialLinks, pages, templateId } = websiteConfig;
  const spec = CANVAS_SPECS[templateId] ?? CANVAS_SPECS['violet-bike'];
  const bgSrc = hero.image || spec.canvasUrl;
  const phone = contact.phone?.trim() || '';
  const email = contact.email?.trim() || gymProfile.email;
  const address = contact.address?.trim() || gymProfile.address;
  const [line1, line2] = splitHeadline(hero.title);
  const visibleNav = NAV.filter((n) => pages[n.key] !== false);
  const layout = hero.layout ?? {};
  const heroContainerRef = useRef<HTMLDivElement | null>(null);
  const mainContainerRef = useRef<HTMLElement | null>(null);

  const startDrag = (key: HeroElementKey, e: React.PointerEvent<HTMLElement>) => {
    if (!isPreview) return;
    onSelectElement?.(key);
    if (!onUpdateElementTransform || !heroContainerRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const captureEl = e.currentTarget;
    captureEl.setPointerCapture?.(e.pointerId);
    const rect = heroContainerRef.current.getBoundingClientRect();
    if (!rect.width) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const minX = -35;
    const maxX = 35;
    const minY = -35;
    const maxY = 35;
    const initX = Math.max(minX, Math.min(maxX, layout[key]?.x ?? 0));
    const initY = Math.max(minY, Math.min(maxY, layout[key]?.y ?? 0));
    const initScale = layout[key]?.scale ?? 1;

    const onMove = (ev: PointerEvent) => {
      const dxCqw = ((ev.clientX - startX) / rect.width) * 100;
      const dyCqw = ((ev.clientY - startY) / rect.width) * 100;
      const nextX = Math.max(minX, Math.min(maxX, Number((initX + dxCqw).toFixed(1))));
      const nextY = Math.max(minY, Math.min(maxY, Number((initY + dyCqw).toFixed(1))));
      onUpdateElementTransform(key, { x: nextX, y: nextY, scale: initScale });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      captureEl.releasePointerCapture?.(e.pointerId);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startResize = (key: HeroElementKey, dirX: -1 | 0 | 1, dirY: -1 | 0 | 1, e: React.PointerEvent<HTMLElement>) => {
    if (!isPreview || !onUpdateElementTransform || !heroContainerRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const captureEl = e.currentTarget;
    captureEl.setPointerCapture?.(e.pointerId);
    const rect = heroContainerRef.current.getBoundingClientRect();
    if (!rect.width) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const initX = layout[key]?.x ?? 0;
    const initY = layout[key]?.y ?? 0;
    const initScale = layout[key]?.scale ?? 1;
    const targetBox = captureEl.parentElement;
    const boxWpct = targetBox ? (targetBox.getBoundingClientRect().width / rect.width) * 100 : 20;
    const boxHpct = targetBox ? (targetBox.getBoundingClientRect().height / rect.width) * 100 : 8;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
    let rafId: number | null = null;
    let latestEv: PointerEvent | null = null;

    const applyFrame = () => {
      rafId = null;
      const ev = latestEv;
      if (!ev) return;
      const rawDelta = ((ev.clientX - startX) * dirX + (ev.clientY - startY) * dirY) / (rect.width * 0.25);
      const mult = ev.altKey ? 1.5 : 1;
      const nextScale = Math.max(0.4, Math.min(2.4, Number((initScale + rawDelta * mult).toFixed(2))));
      const dScale = nextScale - initScale;
      let nextX = initX;
      let nextY = initY;
      if (ev.altKey) {
        nextX = Number((initX - (boxWpct * dScale) / 2).toFixed(1));
        nextY = Number((initY - (boxHpct * dScale) / 2).toFixed(1));
      } else {
        if (dirX === -1) nextX = Number((initX - boxWpct * dScale).toFixed(1));
        if (dirY === -1) nextY = Number((initY - boxHpct * dScale).toFixed(1));
      }
      onUpdateElementTransform(key, { x: nextX, y: nextY, scale: nextScale });
    };

    const onMove = (ev: PointerEvent) => {
      latestEv = ev;
      if (rafId === null) rafId = window.requestAnimationFrame(applyFrame);
    };
    const onUp = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      captureEl.releasePointerCapture?.(e.pointerId);
      document.body.style.userSelect = prevUserSelect;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startRotate = (key: HeroElementKey, e: React.PointerEvent) => {
    if (!isPreview || !onUpdateElementTransform) return;
    e.preventDefault();
    e.stopPropagation();
    const targetBox = (e.currentTarget as HTMLElement).parentElement;
    if (!targetBox) return;
    const boxRect = targetBox.getBoundingClientRect();
    const cx = boxRect.left + boxRect.width / 2;
    const cy = boxRect.top + boxRect.height / 2;
    const initX = layout[key]?.x ?? 0;
    const initY = layout[key]?.y ?? 0;
    const initScale = layout[key]?.scale ?? 1;
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
    const initRotate = layout[key]?.rotate ?? 0;

    const onMove = (ev: PointerEvent) => {
      const currentAngle = Math.atan2(ev.clientY - cy, ev.clientX - cx) * (180 / Math.PI);
      const nextRotate = ((Math.round(initRotate + (currentAngle - startAngle)) % 360) + 360) % 360;
      onUpdateElementTransform(key, { x: initX, y: initY, scale: initScale, rotate: nextRotate });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startWidthResize = (key: HeroElementKey, side: 'left' | 'right', e: React.PointerEvent) => {
    if (!isPreview || !onUpdateElementTransform || !heroContainerRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const containerRect = heroContainerRef.current.getBoundingClientRect();
    const targetBox = (e.currentTarget as HTMLElement).parentElement;
    if (!containerRect.width || !targetBox) return;

    const startX = e.clientX;
    const initX = layout[key]?.x ?? 0;
    const initY = layout[key]?.y ?? 0;
    const initScale = layout[key]?.scale ?? 1;
    const initRotate = layout[key]?.rotate ?? 0;
    const measuredPct = (targetBox.getBoundingClientRect().width / containerRect.width) * 100 / initScale;
    const initWidthPct = layout[key]?.widthPct ?? Math.max(12, Math.min(90, Number(measuredPct.toFixed(1))));

    const onMove = (ev: PointerEvent) => {
      const deltaPct = ((ev.clientX - startX) / containerRect.width) * 100 / initScale;
      if (side === 'right') {
        const nextW = Math.max(12, Math.min(90, Number((initWidthPct + deltaPct).toFixed(1))));
        onUpdateElementTransform(key, { x: initX, y: initY, scale: initScale, rotate: initRotate, widthPct: nextW });
      } else {
        const rawW = initWidthPct - deltaPct;
        const clampedW = Math.max(12, Math.min(90, Number(rawW.toFixed(1))));
        const actualDelta = initWidthPct - clampedW;
        const nextX = Number((initX + actualDelta).toFixed(1));
        onUpdateElementTransform(key, { x: nextX, y: initY, scale: initScale, rotate: initRotate, widthPct: clampedW });
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const renderResizeHandles = (key: HeroElementKey) => {
    if (!isPreview || !onUpdateElementTransform || selectedElement !== key) return null;
    const isBg = key === 'heroImage';
    return (
      <>
        {/* 4 Invisible Corner Hit Targets (drag to resize) */}
        <span
          onPointerDown={(e) => startResize(key, -1, -1, e)}
          onClick={(e) => e.stopPropagation()}
          title="Drag top-left corner to resize"
          className={`absolute ${isBg ? 'left-3 top-3' : '-left-1 -top-1'} -translate-x-1/2 -translate-y-1/2 z-30 flex h-6 w-6 min-h-[24px] min-w-[24px] cursor-nwse-resize items-center justify-center bg-transparent touch-none`}
        />
        <span
          onPointerDown={(e) => startResize(key, 1, -1, e)}
          onClick={(e) => e.stopPropagation()}
          title="Drag top-right corner to resize"
          className={`absolute ${isBg ? 'right-3 top-3' : '-right-1 -top-1'} translate-x-1/2 -translate-y-1/2 z-30 flex h-6 w-6 min-h-[24px] min-w-[24px] cursor-nesw-resize items-center justify-center bg-transparent touch-none`}
        />
        <span
          onPointerDown={(e) => startResize(key, -1, 1, e)}
          onClick={(e) => e.stopPropagation()}
          title="Drag bottom-left corner to resize"
          className={`absolute ${isBg ? 'left-3 bottom-3' : '-left-1 -bottom-1'} -translate-x-1/2 translate-y-1/2 z-30 flex h-6 w-6 min-h-[24px] min-w-[24px] cursor-nesw-resize items-center justify-center bg-transparent touch-none`}
        />
        <span
          onPointerDown={(e) => startResize(key, 1, 1, e)}
          onClick={(e) => e.stopPropagation()}
          title="Drag bottom-right corner to resize"
          className={`absolute ${isBg ? 'right-3 bottom-3' : '-right-1 -bottom-1'} translate-x-1/2 translate-y-1/2 z-30 flex h-6 w-6 min-h-[24px] min-w-[24px] cursor-nwse-resize items-center justify-center bg-transparent touch-none`}
        />
        {/* Top & Bottom Invisible Edge Hit Targets */}
        <span
          onPointerDown={(e) => startResize(key, 0, -1, e)}
          onClick={(e) => e.stopPropagation()}
          title="Drag top edge to resize"
          className={`absolute left-1/2 ${isBg ? 'top-3' : '-top-1'} -translate-x-1/2 -translate-y-1/2 z-30 flex h-6 w-6 min-h-[24px] min-w-[24px] cursor-ns-resize items-center justify-center bg-transparent touch-none`}
        />
        <span
          onPointerDown={(e) => startResize(key, 0, 1, e)}
          onClick={(e) => e.stopPropagation()}
          title="Drag bottom edge to resize"
          className={`absolute left-1/2 ${isBg ? 'bottom-3' : '-bottom-1'} -translate-x-1/2 translate-y-1/2 z-30 flex h-6 w-6 min-h-[24px] min-w-[24px] cursor-ns-resize items-center justify-center bg-transparent touch-none`}
        />
        {/* Left & Right Invisible Edge Hit Targets (adjusts box width & wraps text without scaling font) */}
        <span
          onPointerDown={(e) => startWidthResize(key, 'left', e)}
          onClick={(e) => e.stopPropagation()}
          title="Drag left edge to adjust box width & wrap text"
          className={`absolute ${isBg ? 'left-3' : '-left-1'} top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 flex h-6 w-6 min-h-[24px] min-w-[24px] cursor-ew-resize items-center justify-center bg-transparent touch-none`}
        />
        <span
          onPointerDown={(e) => startWidthResize(key, 'right', e)}
          onClick={(e) => e.stopPropagation()}
          title="Drag right edge to adjust box width & wrap text"
          className={`absolute ${isBg ? 'right-3' : '-right-1'} top-1/2 translate-x-1/2 -translate-y-1/2 z-30 flex h-6 w-6 min-h-[24px] min-w-[24px] cursor-ew-resize items-center justify-center bg-transparent touch-none`}
        />
        {/* Rotate Handle placed just above-right inside box bounds so it never protrudes past viewport edge */}
        {!isBg && (
          <span
            onPointerDown={(e) => startRotate(key, e)}
            onClick={(e) => e.stopPropagation()}
            title="Drag to rotate (0°–360°)"
            className="absolute -top-7 right-0 z-30 flex h-6 w-6 min-h-[24px] min-w-[24px] items-center justify-center rounded-full cursor-grab touch-none bg-white text-[#0A1020] border-2 border-[#0A1020] shadow-md hover:scale-110 transition-transform"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </span>
        )}
      </>
    );
  };

  const getAnimationClass = (key: HeroElementKey) => {
    const anim = layout[key]?.animation;
    if (!anim || anim === 'none') return '';
    return `hc-anim-${anim}`;
  };

  const getTransformStyle = (key: HeroElementKey, baseTransform = ''): React.CSSProperties => {
    const t: HeroElementTransform | undefined = layout[key];
    const isBg = key === 'heroImage';
    const rawX = t?.x ?? 0;
    const rawY = t?.y ?? 0;
    const rawScale = t?.scale ?? 1;
    const x = Math.max(isBg ? -15 : -35, Math.min(isBg ? 15 : 35, rawX));
    const y = Math.max(isBg ? -15 : -35, Math.min(isBg ? 15 : 35, rawY));
    const scale = Math.max(0.5, Math.min(isBg ? 1.5 : 2.0, rawScale));
    const rotate = t?.rotate ?? 0;
    const widthPct = t?.widthPct;
    const interactive = Boolean(isPreview && onSelectElement);
    const selected = selectedElement === key;
    const fontOverride = t?.fontPair ? FONT_PAIR_MAP[t.fontPair]?.heading : undefined;
    return {
      transform: `${baseTransform ? baseTransform + ' ' : ''}translate(${x}cqw, ${y}cqw) scale(${scale}) rotate(${rotate}deg)`.trim(),
      transformOrigin: key === 'heroImage' ? 'center center' : 'left top',
      outline: selected ? '2px dashed #D1F568' : undefined,
      outlineOffset: selected ? (key === 'heroImage' ? '-4px' : '4px') : undefined,
      cursor: interactive ? 'grab' : undefined,
      touchAction: interactive ? 'none' : undefined,
      position: 'relative',
      ...(widthPct !== undefined
        ? {
            width: `${widthPct}cqw`,
            maxWidth: '100%',
            whiteSpace: 'normal',
            overflowWrap: 'break-word',
          }
        : {}),
      ...(fontOverride ? { fontFamily: fontOverride } : {}),
    };
  };

  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const heroTextColor = spec.lightCanvas ? '#111827' : '#F8FAFC';
  const heroMutedColor = spec.lightCanvas ? '#374151' : '#D1D5DB';
  const onPrimaryColor = isLightHex(theme.primaryColor) ? '#0A1020' : '#FFFFFF';

  const ctaButtonStyle: React.CSSProperties =
    spec.ctaVariant === 'gradient'
      ? {
          backgroundImage: 'linear-gradient(90deg, var(--site-primary), var(--site-accent))',
          color: '#0A1020',
          borderRadius: 'var(--site-radius)',
        }
      : spec.ctaVariant === 'pill'
        ? {
            backgroundColor: 'var(--site-primary)',
            color: onPrimaryColor,
            borderRadius: '9999px',
          }
        : {
            backgroundColor: 'var(--site-primary)',
            color: onPrimaryColor,
            borderRadius: spec.ctaVariant === 'skew' ? '2px' : 'var(--site-radius)',
          };

  const stats =
    about.stats && about.stats.length > 0
      ? about.stats
      : [
          { id: 'st_1', value: '2,500+', label: 'Happy Members' },
          { id: 'st_2', value: `${Math.max(trainers.length, 10)}+`, label: 'Expert Trainers' },
          { id: 'st_3', value: `${Math.max(machines.length, 50)}+`, label: 'Pro Machines' },
          { id: 'st_4', value: '10+', label: 'Years Experience' },
        ];

  const hidden = new Set(websiteConfig.hiddenBlocks || []);
  const ct = websiteConfig.customTexts || {};
  const cs = websiteConfig.customStyles || {};
  const txt = (key: string, fallback: string) => (ct[key] !== undefined ? ct[key] : fallback);
  const sty = (key: string): React.CSSProperties => {
    const item = cs[key];
    if (!item) return {};
    return {
      ...(item.color ? { color: item.color } : {}),
      ...(item.scale && item.scale !== 1 ? { fontSize: `${Math.round(item.scale * 100)}%` } : {}),
    };
  };
  const dbl = (key: string, fallback: string) =>
    isPreview
      ? {
          onDoubleClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            onDoubleClickArea?.(`block:${key}:${fallback}`);
          },
          title: 'Double-click to edit, resize, or delete',
          className: 'cursor-pointer hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#D1F568]/70',
        }
      : {};

  const pageTitleMap: Record<WebsitePageKey, { title: string; sub: string }> = {
    home: { title: hero.title, sub: hero.subtitle },
    machines: { title: txt('machinesTitle', 'World-Class Machines'), sub: txt('machinesSub', 'Commercial-grade equipment engineered for every muscle group.') },
    gallery: { title: txt('galleryTitle', 'Inside The Club'), sub: txt('gallerySub', 'Training floor, strength zones, and community highlights.') },
    about: { title: txt('aboutBannerTitle', `About ${gymProfile.name}`), sub: txt('aboutBannerSub', 'Our story, coaching standards, and training philosophy.') },
    contact: { title: txt('contactTitle', 'Contact & Free Trial'), sub: txt('contactSub', 'Visit us, call directly, or book your complimentary trial session.') },
  };

  return (
    <SiteThemeProvider theme={theme}>
      <style>{`
        @keyframes hc-marq { to { transform: translateX(-50%); } }
        @keyframes hc-fade-up { from { opacity: 0; translate: 0 18px; } to { opacity: 1; translate: 0 0; } }
        @keyframes hc-slide-left { from { opacity: 0; translate: -24px 0; } to { opacity: 1; translate: 0 0; } }
        @keyframes hc-zoom-in { from { opacity: 0; scale: 0.9; } to { opacity: 1; scale: 1; } }
        @keyframes hc-glow-pulse { 0%, 100% { filter: drop-shadow(0 0 0px var(--site-primary)); } 50% { filter: drop-shadow(0 0 14px var(--site-primary)); } }
        .hc-marq-track { display:inline-flex; gap:44px; animation: hc-marq 28s linear infinite; }
        .hc-anim-fade-up { animation: hc-fade-up 0.7s cubic-bezier(.2,.8,.2,1) both; }
        .hc-anim-slide-left { animation: hc-slide-left 0.7s cubic-bezier(.2,.8,.2,1) both; }
        .hc-anim-zoom-in { animation: hc-zoom-in 0.6s cubic-bezier(.2,.8,.2,1) both; }
        .hc-anim-glow-pulse { animation: hc-glow-pulse 2.2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .hc-marq-track, .hc-anim-fade-up, .hc-anim-slide-left, .hc-anim-zoom-in, .hc-anim-glow-pulse { animation: none !important; } }
      `}</style>

      <LuxurySiteHeader
        gymName={gymProfile.name}
        tagline={gymProfile.tagline}
        logo={gymProfile.logo}
        phone={phone}
        ctaText={hero.ctaText || 'START TODAY'}
        basePath={basePath}
        activePage={page}
        navItems={visibleNav}
        isPreview={isPreview}
        selectedElement={selectedElement}
        onSelectElement={onSelectElement}
        ctaLayout={layout.headerCta}
        onUpdateCtaLayout={(patch) => onUpdateElementTransform?.('headerCta', patch)}
        storageKey={gymProfile.slug}
        onNavigatePage={onNavigatePage}
      />

      <main ref={mainContainerRef} className="relative pb-6 sm:pb-10" style={{ containerType: 'inline-size' }}>
        {page === 'home' && (
          <>
            {/* HERO: Uses shared .container width so hero text, header logo & footer share the exact same left edge */}
            <section className="relative w-full overflow-hidden border-b" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)', backgroundColor: spec.lightCanvas ? '#F8FAFC' : '#080A0F' }}>
              <div ref={heroContainerRef} className="container !px-0 relative overflow-hidden aspect-video" style={{ containerType: 'inline-size' }}>
                <div
                  onPointerDown={(e) => startDrag('heroImage', e)}
                  onDoubleClick={(e) => {
                    if (!isPreview) return;
                    e.stopPropagation();
                    onDoubleClickArea?.('heroImage');
                  }}
                  className={`hc-hero-img-wrap relative w-full h-full ${getAnimationClass('heroImage')}`}
                  style={getTransformStyle('heroImage')}
                >
                  {renderResizeHandles('heroImage')}
                  <img
                    src={bgSrc}
                    alt={gymProfile.name}
                    width={1920}
                    height={1080}
                    fetchPriority="high"
                    decoding="async"
                    className="pointer-events-none block w-full h-full object-cover select-none"
                  />
                </div>

                {/* Optional Vertical Outlined Decorative Text (e.g. STRONG on emerald-cream-band) */}
                {spec.verticalOutlineWord && (
                  <div
                    onPointerDown={(e) => startDrag('outlineWord', e)}
                    className="absolute left-[0.5%] top-0 bottom-0 z-10 hidden sm:flex items-center select-none overflow-hidden"
                    style={{ cursor: isPreview && onSelectElement ? 'grab' : undefined }}
                  >
                    <span
                      className="font-black uppercase leading-none"
                      style={{
                        fontFamily: 'var(--site-font-heading)',
                        fontSize: 'clamp(2.2rem, 7.2cqw, 6.5rem)',
                        writingMode: 'vertical-rl',
                        color: 'transparent',
                        WebkitTextStroke: '1.5px var(--site-primary)',
                        letterSpacing: '0.04em',
                        ...getTransformStyle('outlineWord', 'rotate(180deg)'),
                      }}
                    >
                      {spec.verticalOutlineWord}
                    </span>
                  </div>
                )}

                {/* Exact coordinate-positioned Text Zone matching each reference JPG, aligned with .container on left-aligned heroes */}
                <div
                  data-builder-preview={isPreview ? 'true' : undefined}
                  className="hc-hero-zone z-10"
                  style={
                    {
                      '--hc-left': spec.textSide === 'left' ? 'clamp(16px, 5cqw, 64px)' : spec.boxLeft,
                      '--hc-top': spec.boxTop,
                      '--hc-width': spec.boxWidth,
                    } as React.CSSProperties
                  }
                >
                  <h1
                    onPointerDown={(e) => startDrag('headline', e)}
                    onDoubleClick={(e) => {
                      if (!isPreview) return;
                      e.stopPropagation();
                      onDoubleClickArea?.('headline');
                    }}
                    className={`hc-hero-h1 uppercase select-none ${spec.italicHeadline ? 'italic' : ''} ${getAnimationClass('headline')}`}
                    style={{
                      fontFamily: 'var(--site-font-heading)',
                      fontWeight: spec.bothLinesPrimary ? 400 : 900,
                      letterSpacing: spec.bothLinesPrimary ? '0.01em' : '-0.01em',
                      ...getTransformStyle('headline'),
                    }}
                  >
                    {renderResizeHandles('headline')}
                    {layout.headline?.color ? (
                      <>
                        <span className="block" style={{ color: layout.headline.color }}>{line1}</span>
                        {line2 && <span className="block" style={{ color: layout.headline.color }}>{line2}</span>}
                      </>
                    ) : spec.gradientHeadline ? (
                      <span
                        className="inline-block"
                        style={{
                          backgroundImage: 'linear-gradient(90deg, var(--site-primary), var(--site-accent))',
                          WebkitBackgroundClip: 'text',
                          backgroundClip: 'text',
                          WebkitTextFillColor: 'transparent',
                        }}
                      >
                        {line1}
                        {line2 ? ` ${line2}` : ''}
                      </span>
                    ) : spec.bothLinesPrimary ? (
                      <>
                        <span className="block" style={{ color: 'var(--site-primary)' }}>{line1}</span>
                        {line2 && <span className="block" style={{ color: 'var(--site-primary)' }}>{line2}</span>}
                      </>
                    ) : spec.line1Primary ? (
                      <>
                        <span className="block" style={{ color: 'var(--site-primary)' }}>{line1}</span>
                        {line2 && <span className="hc-hero-line2 block" style={{ color: heroTextColor }}>{line2}</span>}
                      </>
                    ) : (
                      <>
                        <span className="hc-hero-line1 block" style={{ color: heroTextColor }}>{line1}</span>
                        {line2 && <span className="hc-hero-line2-accent block" style={{ color: 'var(--site-primary)' }}>{line2}</span>}
                      </>
                    )}
                  </h1>

                  {hero.subtitle && (
                    <p
                      onPointerDown={(e) => startDrag('subtitle', e)}
                      onDoubleClick={(e) => {
                        if (!isPreview) return;
                        e.stopPropagation();
                        onDoubleClickArea?.('subtitle');
                      }}
                      className={`hc-hero-sub ${layout.subtitle?.widthPct ? '' : 'max-w-md '}font-medium select-none ${getAnimationClass('subtitle')}`}
                      style={{
                        color: layout.subtitle?.color || (spec.bothLinesPrimary ? '#F8FAFC' : heroMutedColor),
                        ...getTransformStyle('subtitle'),
                      }}
                    >
                      {renderResizeHandles('subtitle')}
                      {hero.subtitle}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 sm:gap-4 pt-1">
                    {(() => {
                      const ctaShape = layout.cta?.shape;
                      const ctaColor = layout.cta?.color;
                      const effShape = ctaShape && ctaShape !== 'default' ? ctaShape : spec.ctaVariant;
                      const btnStyle: React.CSSProperties =
                        effShape === 'outline'
                          ? {
                              backgroundColor: 'transparent',
                              color: ctaColor || 'var(--site-primary)',
                              border: `2px solid ${ctaColor || 'var(--site-primary)'}`,
                              borderRadius: 'var(--site-radius)',
                            }
                          : effShape === 'pill'
                            ? {
                                backgroundColor: ctaColor || 'var(--site-primary)',
                                color: ctaColor ? (isLightHex(ctaColor) ? '#0A1020' : '#FFFFFF') : onPrimaryColor,
                                borderRadius: '9999px',
                              }
                            : effShape === 'rect'
                              ? {
                                  backgroundColor: ctaColor || 'var(--site-primary)',
                                  color: ctaColor ? (isLightHex(ctaColor) ? '#0A1020' : '#FFFFFF') : onPrimaryColor,
                                  borderRadius: '2px',
                                }
                              : ctaColor
                                ? { backgroundColor: ctaColor, color: isLightHex(ctaColor) ? '#0A1020' : '#FFFFFF', borderRadius: '2px' }
                                : ctaButtonStyle;
                      return (
                        <a
                          href={isPreview ? undefined : '#enquiry'}
                          draggable={false}
                          onPointerDown={(e) => startDrag('cta', e)}
                          onDoubleClick={(e) => {
                            if (!isPreview) return;
                            e.stopPropagation();
                            onDoubleClickArea?.('cta');
                          }}
                          onClick={(e) => {
                            if (isPreview) e.preventDefault();
                          }}
                          className={`hc-hero-cta inline-block font-extrabold tracking-wider shadow transition-transform hover:scale-[1.02] ${
                            effShape === 'skew' ? '-skew-x-12' : ''
                          } ${getAnimationClass('cta')}`}
                          style={{
                            ...btnStyle,
                            fontFamily: spec.bothLinesPrimary ? 'var(--site-font-body)' : undefined,
                            ...getTransformStyle('cta'),
                          }}
                        >
                          {renderResizeHandles('cta')}
                          <span className={effShape === 'skew' ? 'inline-block skew-x-12' : ''}>
                            {hero.ctaText || 'START TODAY'}
                          </span>
                        </a>
                      );
                    })()}

                    {phone && (
                      <a
                        href={isPreview ? undefined : `tel:${phone}`}
                        draggable={false}
                        onPointerDown={(e) => startDrag('phone', e)}
                        onDoubleClick={(e) => {
                          if (!isPreview) return;
                          e.stopPropagation();
                          onDoubleClickArea?.('phone');
                        }}
                        onClick={(e) => {
                          if (isPreview) e.preventDefault();
                        }}
                        className={`hc-hero-phone inline-flex items-center gap-1.5 text-xs font-bold ${getAnimationClass('phone')}`}
                        style={{ color: layout.phone?.color || heroTextColor, ...getTransformStyle('phone') }}
                      >
                        {renderResizeHandles('phone')}
                        <Phone className="h-3.5 w-3.5" style={{ color: 'var(--site-primary)' }} />
                        <span>{phone}</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* Custom Shapes, Stickers, Symbols & Signs Overlay (Home Hero) */}
                {(hero.stickers ?? []).filter((st) => (st.page || 'home') === 'home').map((st) => {
                  const isSel = Boolean(isPreview && selectedStickerId === st.id);
                  const startStickerDrag = (e: React.PointerEvent) => {
                    if (!isPreview) return;
                    onSelectSticker?.(st.id);
                    if (!onUpdateSticker || !heroContainerRef.current) return;
                    e.preventDefault();
                    e.stopPropagation();
                    const rect = heroContainerRef.current.getBoundingClientRect();
                    if (!rect.width) return;
                    const sx = e.clientX;
                    const sy = e.clientY;
                    const ix = st.x;
                    const iy = st.y;
                    const onMove = (ev: PointerEvent) => {
                      const nx = Math.max(2, Math.min(92, Number((ix + ((ev.clientX - sx) / rect.width) * 100).toFixed(1))));
                      const ny = Math.max(2, Math.min(48, Number((iy + ((ev.clientY - sy) / rect.width) * 100).toFixed(1))));
                      onUpdateSticker(st.id, { x: nx, y: ny });
                    };
                    const onUp = () => {
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                      window.removeEventListener('pointercancel', onUp);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                    window.addEventListener('pointercancel', onUp);
                  };
                  const startStickerResize = (e: React.PointerEvent) => {
                    if (!isPreview || !onUpdateSticker || !heroContainerRef.current) return;
                    e.preventDefault();
                    e.stopPropagation();
                    const rect = heroContainerRef.current.getBoundingClientRect();
                    if (!rect.width) return;
                    const sx = e.clientX;
                    const sy = e.clientY;
                    const initS = st.scale || 1;
                    const onMove = (ev: PointerEvent) => {
                      const delta = ((ev.clientX - sx) + (ev.clientY - sy)) / (rect.width * 0.16);
                      const nextScale = Math.max(0.4, Math.min(3, Number((initS + delta).toFixed(2))));
                      onUpdateSticker(st.id, { scale: nextScale });
                    };
                    const onUp = () => {
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                      window.removeEventListener('pointercancel', onUp);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                    window.addEventListener('pointercancel', onUp);
                  };
                  return (
                    <div
                      key={st.id}
                      onPointerDown={startStickerDrag}
                      onDoubleClick={(e) => {
                        if (!isPreview) return;
                        e.stopPropagation();
                        onSelectSticker?.(st.id);
                        onDoubleClickArea?.(`sticker:${st.id}`);
                      }}
                      className="absolute z-20 select-none"
                      style={{
                        left: `${st.x}cqw`,
                        top: `${st.y}cqw`,
                        transform: `translate(-50%, -50%) scale(${st.scale || 1}) rotate(${st.rotate || 0}deg)`,
                        opacity: st.opacity ?? 1,
                        cursor: isPreview ? 'grab' : undefined,
                        touchAction: isPreview ? 'none' : undefined,
                        outline: isSel ? '2px dashed #D1F568' : undefined,
                        outlineOffset: isSel ? '4px' : undefined,
                      }}
                    >
                      {renderStickerVisual(st)}
                      {isSel && (
                        <>
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSticker?.(st.id);
                            }}
                            title="Remove sticker/shape"
                            className="absolute -top-3 -left-3 z-30 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-white shadow"
                          >
                            <X className="h-3 w-3" />
                          </button>
                          <span
                            onPointerDown={startStickerResize}
                            onClick={(e) => e.stopPropagation()}
                            title="Drag to increase or decrease size"
                            className="absolute -bottom-2 -right-2 z-30 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-[#0A1020] bg-[#D1F568] shadow"
                          />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* COUNTERS STRIP */}
            <section className="r-section border-b" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)', backgroundColor: 'color-mix(in srgb, var(--site-text) 2%, transparent)' }}>
              <div className="r-container r-grid-auto" style={{ '--grid-min': '150px', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                {stats.map((st, idx) =>
                  hidden.has(`homeStat_${idx}`) ? null : (
                    <div key={st.id} className="text-center">
                      {!hidden.has(`homeStatVal_${idx}`) && (
                        <b
                          {...dbl(`homeStatVal_${idx}`, st.value)}
                          className={`block r-step-3 font-black tabular-nums ${isPreview ? 'cursor-pointer hover:underline' : ''}`}
                          style={{ fontFamily: 'var(--site-font-heading)', color: 'var(--site-primary)', ...sty(`homeStatVal_${idx}`) }}
                        >
                          {txt(`homeStatVal_${idx}`, st.value)}
                        </b>
                      )}
                      {!hidden.has(`homeStatLbl_${idx}`) && (
                        <small
                          {...dbl(`homeStatLbl_${idx}`, st.label)}
                          className={`text-xs font-semibold uppercase tracking-[0.18em] ${isPreview ? 'cursor-pointer hover:underline' : ''}`}
                          style={{ color: 'var(--site-muted)', ...sty(`homeStatLbl_${idx}`) }}
                        >
                          {txt(`homeStatLbl_${idx}`, st.label)}
                        </small>
                      )}
                    </div>
                  )
                )}
              </div>
            </section>

            {/* MARQUEE STRIP */}
            <div className="overflow-hidden border-b py-3.5 whitespace-nowrap" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)' }}>
              <div className="hc-marq-track r-step-2 font-black uppercase tracking-widest" style={{ fontFamily: 'var(--site-font-heading)' }}>
                <span>NO PAIN NO GAIN</span><span style={{ color: 'var(--site-primary)' }}>•</span>
                <span>STRONGER EVERY DAY</span><span style={{ color: 'var(--site-accent)' }}>•</span>
                <span>BUILD DISCIPLINE</span><span style={{ color: 'var(--site-primary)' }}>•</span>
                <span>NO PAIN NO GAIN</span><span style={{ color: 'var(--site-accent)' }}>•</span>
                <span>STRONGER EVERY DAY</span><span style={{ color: 'var(--site-primary)' }}>•</span>
                <span>BUILD DISCIPLINE</span>
              </div>
            </div>

            {/* WHY CHOOSE US (6 Cards) */}
            {!hidden.has('whyChooseUsSection') && (
            <section className="r-container r-section">
              <div className="mb-8 text-center space-y-1.5">
                {!hidden.has('whyEyebrow') && (
                  <p {...dbl('whyEyebrow', 'Why Choose Us')} className={`text-xs font-bold uppercase tracking-[0.25em] mx-auto ${isPreview ? 'cursor-pointer hover:underline' : ''}`} style={{ color: 'var(--site-primary)' }}>
                    {txt('whyEyebrow', 'Why Choose Us')}
                  </p>
                )}
                {!hidden.has('whyTitle') && (
                  <h2 {...dbl('whyTitle', 'Built For Serious Progress')} className={`r-step-3 font-black uppercase mx-auto ${isPreview ? 'cursor-pointer hover:underline' : ''}`} style={{ fontFamily: 'var(--site-font-heading)' }}>
                    {txt('whyTitle', 'Built For Serious Progress')}
                  </h2>
                )}
              </div>
              <div className="r-grid-auto" style={{ '--grid-min': '18rem', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                {[
                  { Icon: Dumbbell, title: 'Modern Equipment', desc: 'Calibrated plates, Olympic racks, and commercial-grade machines.' },
                  { Icon: Award, title: 'Certified Trainers', desc: 'Experienced floor coaches guiding technique and progressive overload.' },
                  { Icon: ShieldCheck, title: 'Clean & Hygienic', desc: 'Sanitized floor, fresh air circulation, and spotless locker rooms.' },
                  { Icon: Utensils, title: 'Diet Guidance', desc: 'Practical nutrition plans tailored for fat loss or lean muscle gain.' },
                  { Icon: Clock, title: 'Flexible Timings', desc: 'Early morning to late night access built around your schedule.' },
                  { Icon: Sparkles, title: 'Transparent Plans', desc: 'Clear monthly, quarterly, and annual memberships with zero surprises.' },
                ].map(({ Icon, title, desc }, idx) =>
                  hidden.has(`whyCard_${idx}`) ? null : (
                  <div
                    key={title}
                    className="r-cq-card flex flex-col h-full border p-5 transition-transform duration-300 hover:-translate-y-1"
                    style={{
                      borderRadius: 'var(--site-radius)',
                      borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)',
                      backgroundColor: 'color-mix(in srgb, var(--site-text) 3%, transparent)',
                    }}
                  >
                    <Icon className="mb-3 h-6 w-6" style={{ color: 'var(--site-primary)' }} />
                    {!hidden.has(`whyCardTitle_${idx}`) && (
                      <h3
                        {...dbl(`whyCardTitle_${idx}`, title)}
                        className={`r-step-1 font-bold uppercase ${isPreview ? 'cursor-pointer hover:underline' : ''}`}
                        style={{ fontFamily: 'var(--site-font-heading)', ...sty(`whyCardTitle_${idx}`) }}
                      >
                        {txt(`whyCardTitle_${idx}`, title)}
                      </h3>
                    )}
                    {!hidden.has(`whyCardDesc_${idx}`) && (
                      <p
                        {...dbl(`whyCardDesc_${idx}`, desc)}
                        className={`mt-1.5 r-step--1 leading-relaxed ${isPreview ? 'cursor-pointer hover:underline' : ''}`}
                        style={{ color: 'var(--site-muted)', ...sty(`whyCardDesc_${idx}`) }}
                      >
                        {txt(`whyCardDesc_${idx}`, desc)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
            )}

            {/* SERVICES (6 Programs) */}
            {!hidden.has('servicesSection') && (
            <section className="r-section border-y" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)', backgroundColor: 'color-mix(in srgb, var(--site-text) 2%, transparent)' }}>
              <div className="r-container">
                <div className="mb-8 text-center space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-[0.25em] mx-auto" style={{ color: 'var(--site-accent)' }}>Training Programs</p>
                  {!hidden.has('servicesTitle') && (
                    <h2 {...dbl('servicesTitle', 'Our Services')} className={`r-step-3 font-black uppercase mx-auto ${isPreview ? 'cursor-pointer hover:underline' : ''}`} style={{ fontFamily: 'var(--site-font-heading)' }}>
                      {txt('servicesTitle', 'Our Services')}
                    </h2>
                  )}
                </div>
                <div className="r-grid-auto" style={{ '--grid-min': '18rem', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                  {[
                    ['Weight Training', 'Hypertrophy & compound strength blocks for measurable muscle growth.'],
                    ['Cardio Conditioning', 'Motorized treadmills, rowers, and stair-climbers for stamina.'],
                    ['CrossFit & Turf', 'High-output sled pushes, kettlebells, and metabolic conditioning.'],
                    ['Yoga & Mobility', 'Guided stretching, posture correction, and active recovery.'],
                    ['Personal Training', '1-on-1 coaching with weekly progress and form reviews.'],
                    ['Weight Loss Programs', 'Structured calorie-burn workouts paired with sustainable diet habits.'],
                  ].map(([title, desc], idx) =>
                    hidden.has(`srvCard_${idx}`) ? null : (
                    <div key={title} className="r-cq-card flex flex-col h-full border p-5" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                      {!hidden.has(`srvTitle_${idx}`) && (
                        <h3
                          {...dbl(`srvTitle_${idx}`, title)}
                          className={`r-step-1 font-bold uppercase ${isPreview ? 'cursor-pointer hover:underline' : ''}`}
                          style={{ color: 'var(--site-primary)', fontFamily: 'var(--site-font-heading)', ...sty(`srvTitle_${idx}`) }}
                        >
                          {txt(`srvTitle_${idx}`, title)}
                        </h3>
                      )}
                      {!hidden.has(`srvDesc_${idx}`) && (
                        <p
                          {...dbl(`srvDesc_${idx}`, desc)}
                          className={`mt-1.5 r-step--1 leading-relaxed ${isPreview ? 'cursor-pointer hover:underline' : ''}`}
                          style={{ color: 'var(--site-muted)', ...sty(`srvDesc_${idx}`) }}
                        >
                          {txt(`srvDesc_${idx}`, desc)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>
            )}

            {/* MACHINES PREVIEW */}
            <section id="machines" className="container r-section">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--site-accent)' }}>Equipment</p>
                  <h2 className="mt-1 r-step-2 font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Gym Machines</h2>
                </div>
                <Link
                  href={`${basePath}/machines`}
                  onClick={(e) => {
                    if (isPreview && onNavigatePage) {
                      e.preventDefault();
                      onNavigatePage('machines');
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center text-sm font-bold uppercase"
                  style={{ color: 'var(--site-primary)' }}
                >
                  View All →
                </Link>
              </div>
              {machines.length > 0 ? (
                <SiteMachinesGrid machines={machines.slice(0, 6)} />
              ) : (
                <p className="py-6 text-center text-sm mx-auto" style={{ color: 'var(--site-muted)' }}>Add machines and photos in Website Builder → 4. Machines to showcase them here.</p>
              )}
            </section>

            {/* GALLERY PREVIEW */}
            {gallery.length > 0 && (
              <section id="gallery" className="container r-section">
                <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--site-accent)' }}>Inside The Gym</p>
                    <h2 className="mt-1 r-step-2 font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Photo Gallery</h2>
                  </div>
                  <Link
                    href={`${basePath}/gallery`}
                    onClick={(e) => {
                      if (isPreview && onNavigatePage) {
                        e.preventDefault();
                        onNavigatePage('gallery');
                      }
                    }}
                    className="inline-flex min-h-[44px] items-center text-sm font-bold uppercase"
                    style={{ color: 'var(--site-primary)' }}
                  >
                    Full Gallery →
                  </Link>
                </div>
                <SiteGalleryLightbox items={gallery.slice(0, 6)} />
              </section>
            )}

            {/* PLANS */}
            {plans.length > 0 && (
              <section className="container r-section">
                <h2 className="mb-6 text-center r-step-3 font-black uppercase mx-auto" style={{ fontFamily: 'var(--site-font-heading)' }}>Membership Plans</h2>
                <div className="r-grid-auto" style={{ '--grid-min': '18rem', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                  {plans.map((p) => (
                    <div
                      key={p.id}
                      className="r-cq-card relative flex flex-col justify-between h-full border p-6"
                      style={{
                        borderRadius: 'var(--site-radius)',
                        borderColor: p.featured ? 'var(--site-primary)' : 'color-mix(in srgb, var(--site-text) 12%, transparent)',
                        backgroundColor: 'color-mix(in srgb, var(--site-text) 3%, transparent)',
                      }}
                    >
                      {p.featured && (
                        <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 text-xs font-bold uppercase tracking-widest" style={{ backgroundColor: 'var(--site-primary)', color: onPrimaryColor }}>
                          Most Popular
                        </span>
                      )}
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--site-accent)' }}>{p.durationDays} days</p>
                        <h3 className="mt-1 r-step-1 font-bold uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>{p.name}</h3>
                        <p className="mt-3 r-step-2 font-black tabular-nums" style={{ color: 'var(--site-primary)' }}>₹{p.price.toLocaleString('en-IN')}</p>
                        {p.description && <p className="mt-2 r-step--1" style={{ color: 'var(--site-muted)' }}>{p.description}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* TRAINERS PREVIEW */}
            {trainers.length > 0 && !hidden.has('homeTrainersSection') && (
              <section className="container r-section">
                <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                  <h2 {...dbl('homeTrainersTitle', 'Expert Trainers')} className={`r-step-2 font-black uppercase ${isPreview ? 'cursor-pointer hover:underline' : ''}`} style={{ fontFamily: 'var(--site-font-heading)' }}>
                    {txt('homeTrainersTitle', 'Expert Trainers')}
                  </h2>
                  <Link
                    href={`${basePath}/about`}
                    onClick={(e) => {
                      if (isPreview && onNavigatePage) {
                        e.preventDefault();
                        onNavigatePage('about');
                      }
                    }}
                    className="inline-flex min-h-[44px] items-center text-sm font-bold uppercase"
                    style={{ color: 'var(--site-primary)' }}
                  >
                    Meet Team →
                  </Link>
                </div>
                <div className="r-grid-auto" style={{ '--grid-min': '220px', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                  {trainers.slice(0, 4).map((t) => (
                    <div key={t.id} className="r-cq-card flex flex-col h-full overflow-hidden border" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                      {t.photo ? (
                        <img src={t.photo} alt={t.name} width={400} height={300} loading="lazy" decoding="async" className="aspect-[4/3] max-h-56 w-full object-cover object-[50%_18%]" />
                      ) : (
                        <div className="flex aspect-[4/3] max-h-56 items-center justify-center" style={{ backgroundColor: 'color-mix(in srgb, var(--site-primary) 10%, transparent)' }}>
                          <Users className="h-10 w-10 opacity-40" style={{ color: 'var(--site-primary)' }} />
                        </div>
                      )}
                      <div className="p-4 text-center">
                        <h3 className="r-step-1 font-bold uppercase">{t.name}</h3>
                        <p className="text-sm mt-0.5 mx-auto" style={{ color: 'var(--site-primary)' }}>{t.speciality}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* TESTIMONIALS */}
            {testimonials.length > 0 && (
              <section className="container r-section">
                <h2 className="mb-6 text-center r-step-2 font-black uppercase mx-auto" style={{ fontFamily: 'var(--site-font-heading)' }}>Member Stories</h2>
                <div className="r-grid-auto" style={{ '--grid-min': '18rem', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
                  {testimonials.map((t) => (
                    <div key={t.id} className="r-cq-card flex flex-col justify-between h-full border p-5 space-y-2" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 10%, transparent)' }}>
                      <div className="text-sm tracking-widest" style={{ color: 'var(--site-accent)' }}>{'★'.repeat(Math.max(1, t.rating || 5))}</div>
                      <p className="r-step--1 italic leading-relaxed" style={{ color: 'var(--site-muted)' }}>&ldquo;{t.text}&rdquo;</p>
                      <p className="text-sm font-bold uppercase" style={{ color: 'var(--site-primary)' }}>{t.name}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* ENQUIRY */}
            <section id="enquiry" className="container r-section">
              <div className="mx-auto max-w-4xl border p-5 sm:p-8" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-primary) 30%, transparent)' }}>
                <div className="mb-5 text-center space-y-1">
                  <p className="text-xs font-bold uppercase tracking-widest mx-auto" style={{ color: 'var(--site-accent)' }}>Free Trial</p>
                  <h2 className="r-step-2 font-black uppercase mx-auto" style={{ fontFamily: 'var(--site-font-heading)' }}>
                    Your Fitness Journey Starts Today
                  </h2>
                </div>
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </div>
            </section>
          </>
        )}

        {/* INNER PAGE BANNER (machines, gallery, contact — without redundant Home / ... breadcrumb) */}
        {page !== 'home' && page !== 'about' && (
          <section className="border-b py-[var(--space-lg)]" style={{ borderColor: 'var(--site-border)', backgroundColor: 'var(--site-surface)' }}>
            <div className="container space-y-1.5">
              <h1 className="r-h1 font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>
                {pageTitleMap[page].title}
              </h1>
              <p className="max-w-2xl r-step-0" style={{ color: 'var(--site-muted)' }}>{pageTitleMap[page].sub}</p>
            </div>
          </section>
        )}

        {/* PAGE 2: MACHINES */}
        {page === 'machines' && (
          <section className="container r-section space-y-10">
            <SiteMachinesGrid machines={machines} />
            <div className="r-grid-auto border p-5 sm:p-6" style={{ '--grid-min': '220px', '--grid-gap': 'var(--space-md)', borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' } as React.CSSProperties}>
              {[
                ['Commercial Calibration', 'Heavy-duty bearings, smooth cables, and competition-grade tolerances.'],
                ['Daily Maintenance', 'Inspected and sanitized every day for safe, uninterrupted training.'],
                ['Full-Body Coverage', 'Dedicated zones for Strength, Cardio, Free Weights, and Functional work.'],
              ].map(([t, d]) => (
                <div key={t} className="space-y-1">
                  <h3 className="r-step-1 font-bold uppercase" style={{ color: 'var(--site-primary)' }}>{t}</h3>
                  <p className="r-step--1" style={{ color: 'var(--site-muted)' }}>{d}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* PAGE 3: GALLERY */}
        {page === 'gallery' && (
          <section className="container r-section">
            <SiteGalleryLightbox items={gallery} />
          </section>
        )}

        {/* PAGE 4: ABOUT */}
        {page === 'about' && (
          <RoyalAboutView
            data={data}
            basePath={basePath}
            heroBgFallback={bgSrc}
            isPreview={isPreview}
            onDoubleClickArea={onDoubleClickArea}
            onNavigatePage={onNavigatePage}
          />
        )}

        {/* PAGE 5: CONTACT + 8-Question FAQ */}
        {page === 'contact' && (
          <section id="enquiry" className="container r-section space-y-12">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                {phone && (
                  <a href={`tel:${phone}`} className="flex min-h-[48px] items-center gap-3 border p-4 hover:border-[var(--site-primary)] transition-colors" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    <Phone className="h-4 w-4 shrink-0" style={{ color: 'var(--site-primary)' }} />
                    <span className="text-sm font-semibold">{phone}</span>
                  </a>
                )}
                {email && (
                  <a href={`mailto:${email}`} className="flex min-h-[48px] items-center gap-3 border p-4 hover:border-[var(--site-primary)] transition-colors" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    <Mail className="h-4 w-4 shrink-0" style={{ color: 'var(--site-primary)' }} />
                    <span className="text-sm break-words min-w-0">{email}</span>
                  </a>
                )}
                <a
                  href={
                    safeHttpUrl(socialLinks.mapsUrl) ||
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || gymProfile.name)}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[48px] flex-wrap items-center justify-between gap-3 border p-4 transition-colors hover:border-[var(--site-primary)]"
                  style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <MapPin className="h-4 w-4 shrink-0" style={{ color: 'var(--site-primary)' }} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--site-primary)' }}>Location</p>
                      <p className="text-sm break-words" style={{ color: 'var(--site-muted)' }}>{address || `${gymProfile.name} on Google Maps`}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded px-3 py-1.5 text-xs font-bold uppercase" style={{ backgroundColor: 'color-mix(in srgb, var(--site-primary) 14%, transparent)', color: 'var(--site-primary)' }}>
                    Open Map ↗
                  </span>
                </a>
                {(() => {
                  const safeMapEmbedUrl = safeHttpUrl(contact.mapEmbedUrl);
                  return safeMapEmbedUrl && !safeMapEmbedUrl.startsWith('#') ? (
                    <div className="r-embed-16-9 rounded-xl border border-[var(--site-border)]">
                      <iframe
                        src={safeMapEmbedUrl}
                        title={`${gymProfile.name} location map`}
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  ) : null;
                })()}
                {timings && timings.length > 0 && (
                  <div className="border p-4 space-y-1.5 text-sm" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    <p className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--site-accent)' }}>Opening Hours</p>
                    {timings.map((tm) => (
                      <div key={tm.day} className="flex justify-between gap-3 border-b py-1.5" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)' }}>
                        <span>{tm.day}</span>
                        <span style={{ color: 'var(--site-muted)' }}>{tm.closed ? 'Closed' : `${tm.open} – ${tm.close}`}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border p-5 sm:p-8 lg:col-span-7" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 14%, transparent)' }}>
                <h2 className="mb-4 r-step-2 font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Book Your Free Trial</h2>
                <SiteEnquiryForm slug={gymProfile.slug} plans={plans} />
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="r-step-2 font-black uppercase" style={{ fontFamily: 'var(--site-font-heading)' }}>Frequently Asked Questions</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {FAQS.map((item, idx) => (
                  <div key={item.q} className="border" style={{ borderRadius: 'var(--site-radius)', borderColor: 'color-mix(in srgb, var(--site-text) 12%, transparent)' }}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                      className="flex min-h-[48px] w-full items-center justify-between gap-3 p-4 text-left text-sm font-bold uppercase tracking-wide"
                    >
                      <span>{item.q}</span>
                      <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`} />
                    </button>
                    {openFaq === idx && (
                      <p className="border-t px-4 py-3 text-sm leading-relaxed" style={{ borderColor: 'color-mix(in srgb, var(--site-text) 8%, transparent)', color: 'var(--site-muted)' }}>
                        {item.a}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
        {/* Page-scoped Shapes, Stickers, Boxes, Tick Marks & Image Text on non-Home pages (Machines / Gallery / About / Contact) */}
        {page !== 'home' &&
          (hero.stickers ?? [])
            .filter((st) => st.page === page)
            .map((st) => {
              const isSel = Boolean(isPreview && selectedStickerId === st.id);
              const startPageStickerDrag = (e: React.PointerEvent) => {
                if (!isPreview) return;
                onSelectSticker?.(st.id);
                if (!onUpdateSticker || !mainContainerRef.current) return;
                e.preventDefault();
                e.stopPropagation();
                const rect = mainContainerRef.current.getBoundingClientRect();
                if (!rect.width) return;
                const sx = e.clientX;
                const sy = e.clientY;
                const ix = st.x;
                const iy = st.y;
                const onMove = (ev: PointerEvent) => {
                  const nx = Math.max(4, Math.min(94, Number((ix + ((ev.clientX - sx) / rect.width) * 100).toFixed(1))));
                  const ny = Math.max(4, Math.min(92, Number((iy + ((ev.clientY - sy) / rect.height) * 100).toFixed(1))));
                  onUpdateSticker(st.id, { x: nx, y: ny });
                };
                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                  window.removeEventListener('pointercancel', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
                window.addEventListener('pointercancel', onUp);
              };
              const startPageStickerResize = (e: React.PointerEvent) => {
                if (!isPreview || !onUpdateSticker || !mainContainerRef.current) return;
                e.preventDefault();
                e.stopPropagation();
                const rect = mainContainerRef.current.getBoundingClientRect();
                if (!rect.width) return;
                const sx = e.clientX;
                const sy = e.clientY;
                const initS = st.scale || 1;
                const onMove = (ev: PointerEvent) => {
                  const delta = ((ev.clientX - sx) + (ev.clientY - sy)) / (rect.width * 0.16);
                  const nextScale = Math.max(0.4, Math.min(3, Number((initS + delta).toFixed(2))));
                  onUpdateSticker(st.id, { scale: nextScale });
                };
                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                  window.removeEventListener('pointercancel', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
                window.addEventListener('pointercancel', onUp);
              };
              return (
                <div
                  key={st.id}
                  onPointerDown={startPageStickerDrag}
                  onDoubleClick={(e) => {
                    if (!isPreview) return;
                    e.stopPropagation();
                    onSelectSticker?.(st.id);
                    onDoubleClickArea?.(`sticker:${st.id}`);
                  }}
                  className="absolute z-30 select-none"
                  style={{
                    left: `${st.x}%`,
                    top: `${st.y}%`,
                    transform: `translate(-50%, -50%) scale(${st.scale || 1}) rotate(${st.rotate || 0}deg)`,
                    opacity: st.opacity ?? 1,
                    cursor: isPreview ? 'grab' : undefined,
                    touchAction: isPreview ? 'none' : undefined,
                    outline: isSel ? '2px dashed #D1F568' : undefined,
                    outlineOffset: isSel ? '4px' : undefined,
                  }}
                >
                  {renderStickerVisual(st)}
                  {isSel && (
                    <>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSticker?.(st.id);
                        }}
                        title="Remove sticker/shape"
                        className="absolute -top-3 -left-3 z-40 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-white shadow"
                      >
                        <X className="h-3 w-3" />
                      </button>
                      <span
                        onPointerDown={startPageStickerResize}
                        onClick={(e) => e.stopPropagation()}
                        title="Drag to increase or decrease size"
                        className="absolute -bottom-2 -right-2 z-40 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-[#0A1020] bg-[#D1F568] shadow"
                      />
                    </>
                  )}
                </div>
              );
            })}
      </main>

      <LuxurySiteFooter
        gymName={gymProfile.name}
        tagline={gymProfile.tagline}
        contact={contact}
        socialLinks={socialLinks}
        timings={timings}
        basePath={basePath}
        navItems={visibleNav}
        isPreview={isPreview}
        onNavigatePage={onNavigatePage}
      />

      <LuxuryMobileBottomHeader
        basePath={basePath}
        activePage={page}
        navItems={visibleNav}
        isPreview={isPreview}
        onNavigatePage={onNavigatePage}
      />
    </SiteThemeProvider>
  );
}
