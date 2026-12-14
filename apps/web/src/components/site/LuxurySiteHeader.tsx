'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Dumbbell, Home, Images, Info, Phone } from 'lucide-react';
import { HeroElementKey, HeroElementTransform, WebsitePageKey } from '@/lib/website-types';
import { useResizable } from '@/hooks/useResizable';
import { ResizableHandlesOverlay } from '@/components/site/ResizableHandlesOverlay';
import './luxury-chrome.css';

export type MobileNavMode = 'bottom-bar';
export const MOBILE_NAV: MobileNavMode = 'bottom-bar';

interface NavEntry {
  key: WebsitePageKey;
  label: string;
  suffix: string;
}

interface LuxurySiteHeaderProps {
  gymName: string;
  tagline?: string;
  logo?: string | null;
  phone?: string | null;
  ctaText: string;
  ctaColorText?: string;
  basePath: string;
  activePage: WebsitePageKey;
  navItems: NavEntry[];
  isPreview?: boolean;
  selectedElement?: HeroElementKey | null;
  onSelectElement?: (el: HeroElementKey) => void;
  ctaLayout?: HeroElementTransform;
  onUpdateCtaLayout?: (patch: HeroElementTransform) => void;
  storageKey?: string;
  onNavigatePage?: (page: WebsitePageKey) => void;
}

const BOTTOM_TITLE_MAP: Record<WebsitePageKey, string> = {
  home: 'Home',
  machines: 'Machines',
  gallery: 'Gallery',
  about: 'About',
  contact: 'Contact',
};

export function LuxurySiteHeader({
  gymName,
  tagline,
  logo,
  phone,
  ctaText,
  ctaColorText,
  basePath,
  activePage,
  navItems,
  isPreview,
  selectedElement,
  onSelectElement,
  ctaLayout,
  onUpdateCtaLayout,
  storageKey,
  onNavigatePage,
}: LuxurySiteHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [spyPage, setSpyPage] = useState<WebsitePageKey>(activePage);
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [ctaOffset, setCtaOffset] = useState({ x: 0, y: 0 });
  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [slotSize, setSlotSize] = useState<{ w: number; h: number } | null>(null);

  const lastScrollY = useRef(0);
  const rafRef = useRef<number | null>(null);
  const headerContainerRef = useRef<HTMLDivElement | null>(null);
  const brandRef = useRef<HTMLAnchorElement | null>(null);
  const ctaWrapperRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const navNaturalWidthRef = useRef<number>(430);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0, opacity: 0 });

  const isCtaSelected = Boolean(isPreview && selectedElement === 'headerCta');
  const hasExplicitRect =
    ctaLayout?.width !== undefined ||
    ctaLayout?.height !== undefined ||
    ctaLayout?.offsetX !== undefined ||
    ctaLayout?.offsetY !== undefined ||
    ctaLayout?.rotate !== undefined;

  const {
    rect: ctaRect,
    isDragging: isCtaDragging,
    startResize: startCtaResize,
    startRotate: startCtaRotate,
    setRect: setCtaRect,
  } = useResizable({
    initialWidth: slotSize?.w ?? 148,
    initialHeight: slotSize?.h ?? 38,
    minWidth: 120,
    minHeight: 36,
    containerRef: headerContainerRef,
    controlledValue: ctaLayout
      ? {
          width: ctaLayout.width,
          height: ctaLayout.height,
          offsetX: ctaLayout.offsetX,
          offsetY: ctaLayout.offsetY,
          rotate: ctaLayout.rotate,
        }
      : undefined,
    storageKey: storageKey ? `website-builder:headerCta:${storageKey}` : 'website-builder:headerCta:default',
    enabled: Boolean(isPreview && onUpdateCtaLayout),
    onCommit: (finalRect) => {
      onUpdateCtaLayout?.({
        width: finalRect.width,
        height: finalRect.height,
        offsetX: finalRect.offsetX,
        offsetY: finalRect.offsetY,
        rotate: finalRect.rotate,
      });
    },
  });

  // Measure natural CTA button slot once so resizing never shifts sibling nav links
  useEffect(() => {
    const el = ctaWrapperRef.current;
    if (!el || slotSize) return;
    const w = Math.max(120, Math.round(el.offsetWidth || 148));
    const h = Math.max(36, Math.round(el.offsetHeight || 38));
    setSlotSize({ w, h });
    if (!hasExplicitRect && w > ctaRect.width) {
      setCtaRect({ ...ctaRect, width: w, height: h });
    }
  }, [slotSize, hasExplicitRect, ctaRect, setCtaRect]);

  useEffect(() => {
    setSpyPage(activePage);
  }, [activePage]);

  // Content-driven ResizeObserver: hide desktop nav whenever links no longer fit cleanly (bottom bar handles mobile/tablet)
  useEffect(() => {
    const containerEl = headerContainerRef.current;
    if (!containerEl) return;

    const measureFit = () => {
      const rootEl = containerEl.closest('.site-responsive-root');
      const previewEl = containerEl.closest('[data-preview-device]') as HTMLElement | null;
      const previewMode = previewEl?.dataset.previewDevice;

      if (previewMode === 'desktop') {
        setNavCollapsed((prev) => (prev ? false : prev));
        if (rootEl) rootEl.setAttribute('data-nav-collapsed', 'false');
        return;
      }
      if (previewMode === 'mobile' || previewMode === 'tablet') {
        setNavCollapsed((prev) => (!prev ? true : prev));
        if (rootEl) rootEl.setAttribute('data-nav-collapsed', 'true');
        return;
      }

      if (navRef.current && navRef.current.scrollWidth > 0 && !navCollapsed) {
        navNaturalWidthRef.current = Math.max(navNaturalWidthRef.current, navRef.current.scrollWidth);
      }
      const available = containerEl.clientWidth - 32;
      const brandW = brandRef.current ? brandRef.current.scrollWidth : 150;
      const ctaW = ctaWrapperRef.current ? Math.max(120, ctaWrapperRef.current.offsetWidth) : 148;
      const needed = brandW + navNaturalWidthRef.current + ctaW + 48;
      const shouldCollapse = available < needed;
      setNavCollapsed((prev) => (prev !== shouldCollapse ? shouldCollapse : prev));
      if (rootEl) {
        rootEl.setAttribute('data-nav-collapsed', shouldCollapse ? 'true' : 'false');
      }
    };

    measureFit();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measureFit);
      return () => window.removeEventListener('resize', measureFit);
    }
    const ro = new ResizeObserver(measureFit);
    ro.observe(containerEl);
    return () => ro.disconnect();
  }, [navItems.length, gymName, navCollapsed]);

  const moveIndicatorTo = useCallback((key: WebsitePageKey) => {
    const el = linkRefs.current[key];
    const navEl = navRef.current;
    if (!el || !navEl) return;
    const navRect = navEl.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    setIndicator({
      left: elRect.left - navRect.left,
      width: elRect.width,
      opacity: 1,
    });
  }, []);

  useEffect(() => {
    const onResize = () => moveIndicatorTo(spyPage);
    const t = setTimeout(() => moveIndicatorTo(spyPage), 60);
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', onResize);
    };
  }, [spyPage, moveIndicatorTo]);

  useEffect(() => {
    const updateScroll = () => {
      rafRef.current = null;
      const y = window.scrollY;
      setScrolled(y > 40);
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollPct(Math.min(100, (y / max) * 100));

      const delta = y - lastScrollY.current;
      if (y > 100 && delta > 8) {
        setHidden(true);
      } else if (delta < -8 || y <= 60) {
        setHidden(false);
      }
      lastScrollY.current = y;
    };

    const onScroll = () => {
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(updateScroll);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    if (activePage !== 'home') return;
    const targets: Array<{ id: string; key: WebsitePageKey }> = [
      { id: 'machines', key: 'machines' },
      { id: 'gallery', key: 'gallery' },
      { id: 'enquiry', key: 'contact' },
    ];
    const els = targets
      .map((t) => ({ el: document.getElementById(t.id), key: t.key }))
      .filter((x): x is { el: HTMLElement; key: WebsitePageKey } => Boolean(x.el));
    if (els.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((e) => e.isIntersecting);
        if (visible) {
          const match = els.find((x) => x.el === visible.target);
          if (match) setSpyPage(match.key);
        } else if (window.scrollY < 260) {
          setSpyPage('home');
        }
      },
      { threshold: 0.35 }
    );
    els.forEach((x) => io.observe(x.el));
    return () => io.disconnect();
  }, [activePage]);

  const handleNavClick = (key: WebsitePageKey, e: React.MouseEvent) => {
    if (isPreview && onNavigatePage) {
      e.preventDefault();
      onNavigatePage(key);
    }
  };

  const handleCtaMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isCtaSelected || isCtaDragging) return;
    if (typeof window !== 'undefined' && !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(-8, Math.min(8, ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 8));
    const y = Math.max(-8, Math.min(8, ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * 8));
    setCtaOffset({ x, y });
  };

  const handleCtaClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isPreview) {
      e.preventDefault();
      e.stopPropagation();
      onSelectElement?.('headerCta');
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const id = Date.now();
    setRipples((prev) => [...prev, { id, x: e.clientX - rect.left, y: e.clientY - rect.top }]);
    setTimeout(() => setRipples((prev) => prev.filter((r) => r.id !== id)), 550);
  };

  const useExplicitSizing = Boolean(hasExplicitRect || isCtaSelected || isCtaDragging);
  const telHref = phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : '';

  return (
    <div
      className="luxury-chrome-scope sticky top-0 z-40 overflow-visible"
      data-nav-collapsed={navCollapsed ? 'true' : 'false'}
    >
      <header
        className={`lux-header-enter lux-header-glass lux-conic-hairline relative flex items-center overflow-visible ${
          scrolled ? 'is-scrolled min-h-[60px]' : 'min-h-[clamp(64px,7vw,84px)] py-2'
        } ${hidden && !isPreview ? 'is-hidden' : ''}`}
      >
        <div
          ref={headerContainerRef}
          className="container flex flex-nowrap items-center justify-between gap-3 overflow-visible"
        >
          {/* Logo + Full Gym Name (never truncated with ellipsis) */}
          <Link
            ref={brandRef}
            href={basePath || '#'}
            onClick={(e) => handleNavClick('home', e)}
            className="lux-logo-link lux-header-stagger flex items-center gap-2.5 sm:gap-3 shrink-0"
            style={{ '--stagger': '60ms' } as React.CSSProperties}
          >
            <span
              className="lux-logo-box flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--site-border)] bg-[var(--site-card)]"
              style={{ transform: scrolled ? 'scale(0.92)' : undefined }}
            >
              {logo ? (
                <img src={logo} alt={gymName} width={44} height={44} className="h-full w-full rounded-xl object-contain p-0.5" />
              ) : (
                <Dumbbell className="h-5 w-5" style={{ color: 'var(--site-primary-ink, var(--accent))' }} />
              )}
            </span>
            <div className="leading-none">
              <span className="lux-logo-shimmer lux-brand-name block font-extrabold uppercase tracking-[0.12em] text-[var(--site-text)]">
                {gymName}
              </span>
              {tagline && (
                <small className="lux-brand-tagline mt-1 text-[10px] uppercase tracking-[0.2em] text-[var(--site-muted)]">
                  {tagline}
                </small>
              )}
            </div>
          </Link>

          {/* Desktop Nav (shown ONLY when ResizeObserver confirms it fits cleanly) */}
          <nav
            ref={navRef}
            onMouseLeave={() => moveIndicatorTo(spyPage)}
            aria-label="Primary Navigation"
            className="lux-desktop-nav lux-header-stagger relative items-center gap-5 xl:gap-6 shrink-0 whitespace-nowrap font-bold uppercase tracking-[0.14em]"
            style={{ '--stagger': '140ms', fontSize: 'clamp(0.72rem, 0.7rem + 0.15vw, 0.85rem)' } as React.CSSProperties}
          >
            <span
              aria-hidden="true"
              className="lux-sliding-indicator pointer-events-none absolute -bottom-1.5 h-[2px] rounded-full"
              style={{
                left: 0,
                width: `${indicator.width}px`,
                opacity: indicator.opacity,
                transform: `translateX(${indicator.left}px)`,
                background: 'var(--accent)',
                boxShadow: '0 0 12px var(--accent-glow)',
              }}
            />
            {navItems.map((n) => {
              const isActive = spyPage === n.key;
              return (
                <Link
                  key={n.key}
                  ref={(el) => {
                    linkRefs.current[n.key] = el;
                  }}
                  href={`${basePath}${n.suffix}`}
                  aria-current={isActive ? 'page' : undefined}
                  onMouseEnter={() => moveIndicatorTo(n.key)}
                  onClick={(e) => handleNavClick(n.key, e)}
                  className="lux-nav-link py-1"
                  style={{ color: isActive ? 'var(--site-primary-ink, var(--site-text))' : 'var(--site-muted)' }}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Slot: Tablet/Desktop CTA + Phone-only Call Icon (<640px uses bottom bar) */}
          <div
            className="lux-header-stagger relative flex items-center gap-2 shrink-0 overflow-visible"
            style={{ '--stagger': '210ms', zIndex: isCtaSelected ? 60 : 20 } as React.CSSProperties}
          >
            {telHref && (
              <a
                href={telHref}
                aria-label={`Call ${gymName}`}
                className="lux-phone-call-btn min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--site-border)] bg-[var(--site-card)] text-[var(--site-primary-ink)]"
              >
                <Phone className="h-4 w-4" />
              </a>
            )}

            <div
              className="luxury-header-cta-slot relative shrink-0 overflow-visible"
              style={
                slotSize && useExplicitSizing
                  ? { width: `${slotSize.w}px`, height: `${slotSize.h}px` }
                  : { minHeight: '44px' }
              }
            >
              <div
                ref={ctaWrapperRef}
                className="relative overflow-visible"
                style={{
                  width: useExplicitSizing ? `${ctaRect.width}px` : undefined,
                  height: useExplicitSizing ? `${ctaRect.height}px` : undefined,
                  minHeight: '44px',
                  transform: `translate3d(${ctaRect.offsetX}px, ${ctaRect.offsetY}px, 0) rotate(${ctaRect.rotate}deg)`,
                  transformOrigin: 'center center',
                  transition: isCtaDragging ? 'none' : undefined,
                  ['--cta-h' as string]: `${ctaRect.height}px`,
                }}
              >
                <Link
                  href={`${basePath}/contact#enquiry`}
                  onMouseMove={handleCtaMove}
                  onMouseLeave={() => setCtaOffset({ x: 0, y: 0 })}
                  onClick={handleCtaClick}
                  title={isPreview ? 'Click to select & resize START TODAY button' : undefined}
                  className={`lux-cta-btn flex min-h-[44px] h-full w-full items-center justify-center whitespace-nowrap rounded-lg px-5 py-2 font-extrabold uppercase tracking-[0.12em] ${
                    isCtaDragging ? 'is-resizing' : ''
                  }`}
                  style={{
                    color: ctaColorText || 'var(--site-on-primary, #ffffff)',
                    fontSize: useExplicitSizing
                      ? 'clamp(11px, calc(var(--cta-h, 38px) * 0.28), 20px)'
                      : '11px',
                    transform:
                      isCtaSelected || isCtaDragging
                        ? undefined
                        : `translate3d(${ctaOffset.x}px, ${ctaOffset.y}px, 0)`,
                  }}
                >
                  <span className="lux-cta-shimmer" aria-hidden="true">
                    {ripples.map((r) => (
                      <span
                        key={r.id}
                        className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-white/50"
                        style={{ left: r.x, top: r.y }}
                      />
                    ))}
                  </span>
                  <span className="relative z-10 flex items-center justify-center whitespace-nowrap">
                    {ctaText || 'START TODAY'}
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* 2px Scroll Progress Bar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-75"
          style={{
            width: `${scrollPct}%`,
            background: 'linear-gradient(90deg, var(--accent), #ffffff)',
            boxShadow: '0 0 10px var(--accent)',
          }}
        />
      </header>

      <ResizableHandlesOverlay
        visible={isCtaSelected}
        targetRef={ctaWrapperRef}
        width={ctaRect.width}
        height={ctaRect.height}
        offsetX={ctaRect.offsetX}
        offsetY={ctaRect.offsetY}
        rotate={ctaRect.rotate}
        isDragging={isCtaDragging}
        onResizeStart={startCtaResize}
        onRotateStart={(e) => startCtaRotate(ctaWrapperRef.current, e)}
      />
    </div>
  );
}

const BOTTOM_ICONS: Record<WebsitePageKey, React.ComponentType<{ className?: string }>> = {
  home: Home,
  machines: Dumbbell,
  gallery: Images,
  about: Info,
  contact: Phone,
};

/**
 * Shared 5-column Bottom Navigation Bar across ALL pages (<= 820px and preview devices).
 * Equal 1fr columns, 22px icons, >=56px height, safe-area inset, zero ellipsis/overflow clipping.
 */
export function LuxuryMobileBottomHeader({
  basePath,
  activePage,
  navItems,
  isPreview,
  onNavigatePage,
}: {
  basePath: string;
  activePage: WebsitePageKey;
  navItems: NavEntry[];
  isPreview?: boolean;
  onNavigatePage?: (page: WebsitePageKey) => void;
}) {
  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="lux-bottom-header sticky bottom-0 left-0 right-0 z-50 border-t border-[var(--site-border)] bg-[var(--site-bg)] shadow-[0_-6px_20px_rgba(0,0,0,0.12)]"
    >
      <div className="container !px-1">
        <div className="lux-bottom-nav-grid">
          {navItems.map((n) => {
            const Icon = BOTTOM_ICONS[n.key] || Home;
            const isActive = activePage === n.key;
            const displayLabel = BOTTOM_TITLE_MAP[n.key] || n.label;
            return (
              <Link
                key={n.key}
                href={`${basePath}${n.suffix}`}
                onClick={(e) => {
                  if (isPreview && onNavigatePage) {
                    e.preventDefault();
                    onNavigatePage(n.key);
                  }
                }}
                aria-current={isActive ? 'page' : undefined}
                className="lux-bottom-nav-item transition-colors"
                style={{
                  color: isActive ? 'var(--site-primary-ink, #ff2e93)' : 'var(--site-muted)',
                }}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-0.5 w-7 rounded-full"
                    style={{ backgroundColor: 'var(--site-primary, #ff2e93)' }}
                  />
                )}
                <Icon className="h-[22px] w-[22px] shrink-0" />
                <span className="lux-bottom-nav-label">{displayLabel}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
