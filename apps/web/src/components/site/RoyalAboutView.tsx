'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Target,
  Utensils,
  X,
  Youtube,
} from 'lucide-react';
import {
  ABOUT_STORY_DEFAULTS,
  DEFAULT_ABOUT_STATS,
  DEFAULT_GALLERY_FALLBACKS,
  DEFAULT_OWNER_PROFILE,
  DEFAULT_SAMPLE_TRAINERS,
  DEFAULT_TESTIMONIALS,
  DEFAULT_VALUE_PILLARS,
  DEFAULT_WHY_CHOOSE_US,
  SILHOUETTE_DATA_URL,
} from '@/lib/about-defaults';
import type { AboutTrainerProfile, SiteData, WebsitePageKey } from '@/lib/website-types';
import { safeHttpUrl } from '@/components/site/LuxurySiteFooter';
import './luxury-chrome.css';

interface RoyalAboutViewProps {
  data: SiteData;
  basePath: string;
  heroBgFallback: string;
  isPreview?: boolean;
  onDoubleClickArea?: (area: string) => void;
  onNavigatePage?: (page: WebsitePageKey) => void;
}

function RevealBlock({
  children,
  className = '',
  delayMs = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`about-reveal ${visible ? 'is-visible' : ''} ${className}`}
      style={{ '--reveal-delay': `${delayMs}ms` } as React.CSSProperties}
    >
      {children}
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  as = 'h2',
}: {
  eyebrow: string;
  title: string;
  as?: 'h1' | 'h2';
}) {
  const Tag = as;
  return (
    <div className="space-y-2 w-full min-w-0">
      <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--site-primary-ink)]">
        {eyebrow}
      </p>
      <Tag
        className={`${as === 'h1' ? 'r-h1' : 'r-h2'} font-black uppercase text-[var(--site-text)]`}
        style={{ fontFamily: 'var(--site-font-heading)' }}
      >
        {title}
      </Tag>
      <div className="about-heading-underline" aria-hidden="true" />
    </div>
  );
}

function CountUpStat({ value, label }: { value: string; label: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [display, setDisplay] = useState(value);
  const animatedRef = useRef(false);

  useEffect(() => {
    setDisplay(value);
    animatedRef.current = false;
  }, [value]);

  useEffect(() => {
    const el = ref.current;
    const match = value.trim().match(/^([\d,]+)(.*)$/);
    if (!el || !match) return;

    const targetNum = Number.parseInt(match[1].replace(/,/g, ''), 10);
    const suffix = match[2] || '';
    if (!Number.isFinite(targetNum) || targetNum <= 0) return;

    const reduceMotion =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || typeof IntersectionObserver === 'undefined') return;

    const io = new IntersectionObserver(
      (entries) => {
        if (animatedRef.current || !entries.some((e) => e.isIntersecting)) return;
        animatedRef.current = true;
        io.disconnect();

        const duration = 950;
        const start = performance.now();
        const step = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          const current = Math.round(targetNum * eased);
          setDisplay(`${current.toLocaleString('en-IN')}${suffix}`);
          if (t < 1) {
            window.requestAnimationFrame(step);
          } else {
            setDisplay(value);
          }
        };
        window.requestAnimationFrame(step);
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [value]);

  return (
    <div
      ref={ref}
      className="rounded-2xl border border-[var(--site-border)] bg-[var(--site-card)] px-4 py-6 text-center shadow-sm"
    >
      <b
        className="block text-3xl sm:text-4xl font-black tabular-nums text-[var(--site-primary-ink)]"
        style={{ fontFamily: 'var(--site-font-heading)' }}
      >
        {display}
      </b>
      <small className="mt-1.5 block text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--site-muted)]">
        {label}
      </small>
    </div>
  );
}

function getFeatureIcon(key?: string) {
  switch (key) {
    case 'award':
      return Award;
    case 'shield':
      return ShieldCheck;
    case 'clock':
      return Clock;
    case 'target':
      return Target;
    case 'utensils':
      return Utensils;
    default:
      return Dumbbell;
  }
}

export function RoyalAboutView({
  data,
  basePath,
  heroBgFallback,
  isPreview,
  onDoubleClickArea,
  onNavigatePage,
}: RoyalAboutViewProps) {
  const { gymProfile, websiteConfig, trainers, gallery, testimonials } = data;
  const { hero, about, socialLinks, contact } = websiteConfig;

  const gymName = gymProfile.name || 'ROYAL';
  const phone = contact.phone || gymProfile.phone || '+91 98765 43210';
  const whatsappClean = (socialLinks.whatsapp || phone).replace(/\D/g, '');
  const mapsHref =
    safeHttpUrl(socialLinks.mapsUrl) ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address || gymProfile.address || gymName)}`;

  // Spotlight mouse tracker for cards
  const onSpotlightMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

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

  // Normalized section data
  const storyParagraphs =
    about.paragraphs && about.paragraphs.length > 0
      ? about.paragraphs.filter((p) => p.trim())
      : about.text?.trim()
        ? about.text
            .split(/\n{2,}/)
            .map((p) => p.trim())
            .filter(Boolean)
        : ABOUT_STORY_DEFAULTS.paragraphs(gymName);
  const establishedBadge = txt(
    'aboutBadge',
    about.establishedBadge?.trim() ||
      `Established ${about.establishedYear?.trim() || ABOUT_STORY_DEFAULTS.establishedYear}`
  );
  const storyEyebrow = txt('aboutEyebrow', about.storyEyebrow?.trim() || 'Our Story');
  const storyHeading = txt('aboutHeading', about.storyHeading?.trim() || `${gymName} — Built For Real Progress`);
  const missionLabel = txt('aboutMissionLabel', about.missionLabel?.trim() || 'Our Mission');
  const missionLine = txt('aboutMission', about.mission?.trim() || ABOUT_STORY_DEFAULTS.mission);
  const storyImg = about.image || hero.image || heroBgFallback;
  const storyImgAlt = about.imageAlt?.trim() || `${gymName} — ${ABOUT_STORY_DEFAULTS.imageAlt}`;

  const owner = {
    ...DEFAULT_OWNER_PROFILE,
    ...(about.owner || {}),
    achievements:
      about.owner?.achievements && about.owner.achievements.length > 0
        ? about.owner.achievements
        : DEFAULT_OWNER_PROFILE.achievements,
  };
  const ownerInstagramHref = safeHttpUrl(owner.instagram);
  const ownerYoutubeHref = safeHttpUrl(owner.youtube);

  const statsList =
    about.stats && about.stats.length >= 4
      ? about.stats
      : DEFAULT_ABOUT_STATS.map((def, idx) => about.stats?.[idx] || def);

  const trainerProfiles: AboutTrainerProfile[] = useMemo(() => {
    if (Array.isArray(about.teamProfiles)) {
      return [...about.teamProfiles].sort((a, b) => a.order - b.order);
    }
    if (trainers && trainers.length > 0) {
      return trainers.map((t, idx) => ({
        id: t.id,
        name: t.name,
        role: t.speciality || 'Certified Coach',
        experienceYears: t.experienceYears || 4,
        specialities: [t.speciality || 'Strength', 'Coaching'],
        certifications: ['Certified Fitness Trainer'],
        bio: `Specializes in ${t.speciality || 'strength & conditioning'} with structured weekly coaching and movement feedback.`,
        photo: t.photo || '',
        photoAlt: `${t.name} portrait`,
        instagram: socialLinks.instagram || 'https://instagram.com',
        whatsapp: whatsappClean,
        order: idx,
      }));
    }
    return DEFAULT_SAMPLE_TRAINERS;
  }, [about.teamProfiles, trainers, socialLinks.instagram, whatsappClean]);

  const whyCards =
    about.whyChooseUs && about.whyChooseUs.length > 0 ? about.whyChooseUs : DEFAULT_WHY_CHOOSE_US;

  const valuePillars =
    about.values && about.values.length >= 3 ? about.values.slice(0, 3) : DEFAULT_VALUE_PILLARS;

  const sliderTestimonials =
    testimonials && testimonials.length > 0 ? testimonials : DEFAULT_TESTIMONIALS;

  const galleryPreview = (
    gallery && gallery.length > 0 ? gallery : DEFAULT_GALLERY_FALLBACKS(heroBgFallback)
  ).slice(0, 6);

  // Trainer Detail Modal state + ESC + focus trap restoration
  const [activeTrainer, setActiveTrainer] = useState<AboutTrainerProfile | null>(null);
  const lastFocusedBtnRef = useRef<HTMLElement | null>(null);
  const modalCloseRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!activeTrainer) return;
    modalCloseRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveTrainer(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      lastFocusedBtnRef.current?.focus?.();
    };
  }, [activeTrainer]);

  // Testimonials Slider state + touch swipe support
  const [slideIdx, setSlideIdx] = useState(0);
  const [showBeforeAfter, setShowBeforeAfter] = useState<'after' | 'before'>('after');
  const testimonialTouchXRef = useRef<number | null>(null);
  const lightboxTouchXRef = useRef<number | null>(null);
  const currentTestimonial = sliderTestimonials[slideIdx % sliderTestimonials.length];

  // Gallery Lightbox state
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  useEffect(() => {
    if (lightboxIdx === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') setLightboxIdx((i) => (i === null ? null : (i + 1) % galleryPreview.length));
      if (e.key === 'ArrowLeft')
        setLightboxIdx((i) => (i === null ? null : (i - 1 + galleryPreview.length) % galleryPreview.length));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [lightboxIdx, galleryPreview.length]);

  const navigateContact = (e: React.MouseEvent) => {
    if (isPreview && onNavigatePage) {
      e.preventDefault();
      onNavigatePage('contact');
    }
  };

  return (
    <div className="luxury-chrome-scope bg-[var(--site-bg)] text-[var(--site-text)]">
      {/* 1. OUR STORY */}
      {!hidden.has('aboutStorySection') && (
      <section
        className="container r-section"
        onDoubleClick={() => {
          if (isPreview) onDoubleClickArea?.('aboutStory');
        }}
      >
        <RevealBlock className="r-split">
          <div className="space-y-5 w-full min-w-0">
            {!hidden.has('aboutBadge') && (
              <div
                {...dbl('aboutBadge', establishedBadge)}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--site-primary)]/40 bg-[var(--site-primary)]/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.2em] text-[var(--site-primary-ink)]"
              >
                <span>{establishedBadge}</span>
              </div>
            )}
            {!hidden.has('aboutHeading') && (
              <div {...dbl('aboutHeading', storyHeading)}>
                <SectionHeading eyebrow={storyEyebrow} title={storyHeading} as="h1" />
              </div>
            )}
            {!hidden.has('aboutStory') && (
              <div className="space-y-3.5 r-step-0 text-[var(--site-muted)]">
                {storyParagraphs.map((para, i) =>
                  hidden.has(`aboutPara_${i}`) ? null : (
                    <p
                      key={i}
                      {...dbl(`aboutPara_${i}`, para)}
                      style={sty(`aboutPara_${i}`)}
                    >
                      {txt(`aboutPara_${i}`, para)}
                    </p>
                  )
                )}
              </div>
            )}
            {!hidden.has('aboutMission') && (
              <div
                {...dbl('aboutMission', missionLine)}
                className="rounded-xl border border-[var(--site-primary)]/30 bg-[var(--site-card)] p-4 sm:p-5 shadow-sm"
              >
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--site-primary-ink)]">
                  {missionLabel}
                </p>
                <p className="mt-1 r-step--1 font-medium text-[var(--site-text)]">{missionLine}</p>
              </div>
            )}
          </div>

          <div className="relative">
            <div
              className="about-owner-frame overflow-hidden rounded-2xl border border-[var(--site-primary)]/45 bg-[var(--site-card)]"
              style={{ aspectRatio: '16 / 11' }}
            >
              <img
                src={storyImg}
                alt={storyImgAlt}
                width={960}
                height={660}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </RevealBlock>
      </section>
      )}

      {/* 2. OWNER / FOUNDER SECTION */}
      <section
        className="r-section border-y border-[var(--site-border)] bg-[var(--site-surface)]"
        onDoubleClick={() => {
          if (isPreview) onDoubleClickArea?.('aboutOwner');
        }}
      >
        <div className="container">
          <RevealBlock className="grid grid-cols-1 lg:grid-cols-12 items-center" >
            <div className="lg:col-span-5 flex justify-center mb-8 lg:mb-0 lg:pr-8">
              <div className="about-owner-frame relative w-full max-w-[260px] overflow-hidden rounded-2xl border-2 border-[var(--site-primary)]/60 bg-[var(--site-card)] aspect-square">
                <img
                  src={owner.photo || SILHOUETTE_DATA_URL}
                  alt={owner.photoAlt || `${owner.name} — ${owner.title}`}
                  width={360}
                  height={360}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover object-top"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/40 to-transparent"
                />
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[var(--site-primary)] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[var(--site-on-primary)]">
                    {owner.experienceYears}+ Yrs Experience
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-white">
                    Head Coach
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-5">
              {!hidden.has('ownerName') && (
                <div {...dbl('ownerName', owner.name)} style={sty('ownerName')}>
                  <SectionHeading
                    eyebrow={txt('ownerTitle', owner.title || 'Founder & Head Coach')}
                    title={txt('ownerName', owner.name)}
                  />
                </div>
              )}
              {!hidden.has('ownerBio') && (
                <p {...dbl('ownerBio', owner.bio)} className="r-step-0 text-[var(--site-muted)]" style={sty('ownerBio')}>
                  {txt('ownerBio', owner.bio)}
                </p>
              )}

              {owner.quote && !hidden.has('ownerQuote') && (
                <blockquote
                  {...dbl('ownerQuote', owner.quote)}
                  className="rounded-xl border-l-4 border-[var(--site-primary)] bg-[var(--site-card)] px-5 py-4 italic r-step--1 text-[var(--site-text)] shadow-sm"
                  style={sty('ownerQuote')}
                >
                  &ldquo;{txt('ownerQuote', owner.quote)}&rdquo;
                </blockquote>
              )}

              <div className="flex flex-wrap gap-2">
                {owner.achievements.map((chip, idx) =>
                  hidden.has(`ownerAch_${idx}`) ? null : (
                    <span
                      key={chip}
                      {...dbl(`ownerAch_${idx}`, chip)}
                      style={sty(`ownerAch_${idx}`)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--site-primary)]/35 bg-[var(--site-primary)]/10 px-3 py-1 text-xs font-medium text-[var(--site-text)]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--site-primary-ink)] shrink-0" />
                      <span>{txt(`ownerAch_${idx}`, chip)}</span>
                    </span>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={`${basePath}/contact#enquiry`}
                  onClick={navigateContact}
                  className="lux-cta-btn inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center rounded-lg px-6 py-3 text-sm font-extrabold uppercase tracking-[0.12em]"
                  style={{ color: 'var(--site-on-primary)' }}
                >
                  <span className="lux-cta-shimmer" aria-hidden="true" />
                  <span className="relative z-10">Contact Owner</span>
                </Link>

                {ownerInstagramHref && (
                  <a
                    href={ownerInstagramHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Owner Instagram"
                    className="flex min-h-[44px] min-w-[44px] h-11 w-11 items-center justify-center rounded-lg border border-[var(--site-border)] bg-[var(--site-card)] text-[var(--site-muted)] hover:border-[var(--site-primary)] hover:text-[var(--site-text)] transition-colors"
                  >
                    <Instagram className="h-4 w-4" />
                  </a>
                )}
                {(owner.whatsapp || whatsappClean) && (
                  <a
                    href={`https://wa.me/${(owner.whatsapp || whatsappClean).replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Owner WhatsApp"
                    className="flex min-h-[44px] min-w-[44px] h-11 w-11 items-center justify-center rounded-lg border border-[var(--site-border)] bg-[var(--site-card)] text-[var(--site-muted)] hover:border-[var(--site-primary)] hover:text-[var(--site-text)] transition-colors"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </a>
                )}
                {ownerYoutubeHref && (
                  <a
                    href={ownerYoutubeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Owner YouTube"
                    className="flex min-h-[44px] min-w-[44px] h-11 w-11 items-center justify-center rounded-lg border border-[var(--site-border)] bg-[var(--site-card)] text-[var(--site-muted)] hover:border-[var(--site-primary)] hover:text-[var(--site-text)] transition-colors"
                  >
                    <Youtube className="h-4 w-4" />
                  </a>
                )}
              </div>
            </div>
          </RevealBlock>
        </div>
      </section>

      {/* 3. STATS COUNTER STRIP */}
      <section className="container r-section">
        <RevealBlock>
          <div className="r-grid-auto" style={{ '--grid-min': '160px', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
            {statsList.slice(0, 4).map((st) => (
              <CountUpStat key={st.id} value={st.value} label={st.label} />
            ))}
          </div>
        </RevealBlock>
      </section>

      {/* 4. MEET OUR TRAINERS */}
      <section className="container r-section space-y-8">
        <RevealBlock className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <SectionHeading eyebrow="Coaching Team" title="Meet Our Trainers" />
          <p className="r-step--1 text-[var(--site-muted)] max-w-sm">
            Tap any coach card to inspect credentials, specialities, and direct WhatsApp booking.
          </p>
        </RevealBlock>

        <div className="r-grid-auto" style={{ '--grid-min': '220px', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
          {trainerProfiles.map((trainer, idx) => (
            <RevealBlock key={trainer.id} delayMs={idx * 70} className="h-full">
              <article
                onMouseMove={onSpotlightMove}
                className="r-cq-card about-spotlight-card about-trainer-card group rounded-2xl border border-[var(--site-border)] bg-[var(--site-card)] overflow-hidden flex flex-col h-full shadow-sm"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    lastFocusedBtnRef.current = e.currentTarget;
                    setActiveTrainer(trainer);
                  }}
                  aria-label={`View profile for ${trainer.name}`}
                  className="relative aspect-[4/3] max-h-64 w-full overflow-hidden bg-[var(--site-surface)] text-left focus-visible:outline-none"
                >
                  <img
                    src={trainer.photo || SILHOUETTE_DATA_URL}
                    alt={trainer.photoAlt || `${trainer.name} — ${trainer.role}`}
                    width={400}
                    height={300}
                    loading="lazy"
                    decoding="async"
                    className="about-trainer-img h-full w-full object-cover object-[50%_18%]"
                  />
                  {/* Bio Overlay sliding up on desktop hover */}
                  <div className="about-trainer-bio absolute inset-x-0 bottom-0 bg-[var(--site-card)]/95 backdrop-blur-md border-t border-[var(--site-primary)]/40 p-4 text-sm text-[var(--site-text)]">
                    <p className="line-clamp-3 leading-relaxed">{trainer.bio}</p>
                    <span className="mt-2 inline-block text-xs font-bold uppercase tracking-wider text-[var(--site-primary-ink)]">
                      Tap for full profile →
                    </span>
                  </div>
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--site-primary-ink)]">
                        {trainer.role}
                      </span>
                      <span className="text-xs text-[var(--site-muted)] shrink-0">{trainer.experienceYears} yrs</span>
                    </div>
                    <h3
                      className="mt-1 r-step-1 font-extrabold uppercase text-[var(--site-text)]"
                      style={{ fontFamily: 'var(--site-font-heading)' }}
                    >
                      {trainer.name}
                    </h3>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {trainer.specialities.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md border border-[var(--site-border)] bg-[var(--site-surface)] px-2 py-0.5 text-xs text-[var(--site-text)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--site-border)] pt-3">
                    <span className="text-xs text-[var(--site-muted)]">
                      {trainer.certifications[0] || 'Certified Coach'}
                    </span>
                    {(trainer.whatsapp || whatsappClean) && (
                      <a
                        href={`https://wa.me/${(trainer.whatsapp || whatsappClean).replace(/\D/g, '')}?text=${encodeURIComponent(`Hi ${gymName}, I'd like coaching details with ${trainer.name}.`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Message ${trainer.name} on WhatsApp`}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--site-primary)]/40 bg-[var(--site-primary)] px-3 py-1.5 text-xs font-bold uppercase text-[var(--site-on-primary)] shrink-0"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Chat</span>
                      </a>
                    )}
                  </div>
                </div>
              </article>
            </RevealBlock>
          ))}
        </div>
      </section>

      {/* 5. WHY CHOOSE US */}
      <section className="r-section border-y border-[var(--site-border)] bg-[var(--site-surface)]">
        <div className="container space-y-10">
          <RevealBlock>
            <SectionHeading eyebrow="Why Choose Us" title="The Training Difference" />
          </RevealBlock>

          <div className="r-grid-auto" style={{ '--grid-min': '18rem', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
            {whyCards.map((item, idx) => {
              if (hidden.has(`aboutWhy_${idx}`)) return null;
              const Icon = getFeatureIcon(item.iconKey);
              return (
                <RevealBlock key={item.id} delayMs={idx * 55} className="h-full">
                  <div
                    onMouseMove={onSpotlightMove}
                    className="r-cq-card about-spotlight-card h-full rounded-2xl border border-[var(--site-border)] bg-[var(--site-card)] p-6 space-y-3 shadow-sm"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--site-primary)]/40 bg-[var(--site-primary)]/12 text-[var(--site-primary-ink)]">
                      <Icon className="h-5 w-5" />
                    </div>
                    {!hidden.has(`aboutWhyTitle_${idx}`) && (
                      <h3
                        {...dbl(`aboutWhyTitle_${idx}`, item.title)}
                        style={sty(`aboutWhyTitle_${idx}`)}
                        className="r-step-1 font-extrabold uppercase tracking-wide text-[var(--site-text)]"
                      >
                        {txt(`aboutWhyTitle_${idx}`, item.title)}
                      </h3>
                    )}
                    {!hidden.has(`aboutWhyDesc_${idx}`) && (
                      <p
                        {...dbl(`aboutWhyDesc_${idx}`, item.description)}
                        style={sty(`aboutWhyDesc_${idx}`)}
                        className="r-step--1 text-[var(--site-muted)]"
                      >
                        {txt(`aboutWhyDesc_${idx}`, item.description)}
                      </p>
                    )}
                  </div>
                </RevealBlock>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. OUR VALUES / PHILOSOPHY */}
      <section className="container r-section space-y-10">
        <RevealBlock>
          <SectionHeading eyebrow="Philosophy" title="Strength · Conditioning · Coaching" />
        </RevealBlock>

        <div className="r-grid-auto" style={{ '--grid-min': '18rem', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
          {valuePillars.map((pillar, idx) =>
            hidden.has(`aboutVal_${idx}`) ? null : (
            <RevealBlock key={pillar.id} delayMs={idx * 75} className="h-full">
              <div
                onMouseMove={onSpotlightMove}
                className="r-cq-card about-spotlight-card h-full rounded-2xl border border-[var(--site-border)] bg-[var(--site-card)] p-7 space-y-3 shadow-sm"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--site-primary)]/40 bg-[var(--site-primary)]/15 text-xs font-black text-[var(--site-primary-ink)]">
                  0{idx + 1}
                </span>
                {!hidden.has(`aboutValTitle_${idx}`) && (
                  <h3
                    {...dbl(`aboutValTitle_${idx}`, pillar.title)}
                    className="r-step-2 font-black uppercase text-[var(--site-text)]"
                    style={{ fontFamily: 'var(--site-font-heading)', ...sty(`aboutValTitle_${idx}`) }}
                  >
                    {txt(`aboutValTitle_${idx}`, pillar.title)}
                  </h3>
                )}
                {!hidden.has(`aboutValText_${idx}`) && (
                  <p
                    {...dbl(`aboutValText_${idx}`, pillar.text)}
                    style={sty(`aboutValText_${idx}`)}
                    className="r-step--1 text-[var(--site-muted)]"
                  >
                    {txt(`aboutValText_${idx}`, pillar.text)}
                  </p>
                )}
              </div>
            </RevealBlock>
          ))}
        </div>
      </section>

      {/* 7. TRANSFORMATIONS / MEMBER TESTIMONIALS SLIDER (with touch swipe) */}
      <section className="r-section border-y border-[var(--site-border)] bg-[var(--site-surface)]">
        <div className="container space-y-8">
          <RevealBlock className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <SectionHeading eyebrow="Transformations & Stories" title="Real Member Results" />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSlideIdx((i) => (i - 1 + sliderTestimonials.length) % sliderTestimonials.length)
                }
                aria-label="Previous testimonial"
                className="flex min-h-[44px] min-w-[44px] h-11 w-11 items-center justify-center rounded-xl border border-[var(--site-border)] bg-[var(--site-card)] text-[var(--site-text)] hover:border-[var(--site-primary)]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setSlideIdx((i) => (i + 1) % sliderTestimonials.length)}
                aria-label="Next testimonial"
                className="flex min-h-[44px] min-w-[44px] h-11 w-11 items-center justify-center rounded-xl border border-[var(--site-border)] bg-[var(--site-card)] text-[var(--site-text)] hover:border-[var(--site-primary)]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </RevealBlock>

          {currentTestimonial && (
            <div
              onTouchStart={(e) => {
                testimonialTouchXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (testimonialTouchXRef.current === null || sliderTestimonials.length <= 1) return;
                const endX = e.changedTouches[0]?.clientX ?? testimonialTouchXRef.current;
                const dx = endX - testimonialTouchXRef.current;
                testimonialTouchXRef.current = null;
                if (dx > 45) setSlideIdx((i) => (i - 1 + sliderTestimonials.length) % sliderTestimonials.length);
                else if (dx < -45) setSlideIdx((i) => (i + 1) % sliderTestimonials.length);
              }}
              className="rounded-2xl border border-[var(--site-border)] bg-[var(--site-card)] p-5 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-center shadow-sm"
            >
              <div className="md:col-span-4 space-y-3">
                <div className="relative overflow-hidden rounded-xl border border-[var(--site-primary)]/40 bg-[var(--site-surface)] aspect-[4/5] max-w-[260px] w-full mx-auto">
                  <img
                    src={
                      showBeforeAfter === 'before' && currentTestimonial.beforeImage
                        ? currentTestimonial.beforeImage
                        : currentTestimonial.afterImage || currentTestimonial.photo || SILHOUETTE_DATA_URL
                    }
                    alt={currentTestimonial.photoAlt || currentTestimonial.name}
                    width={360}
                    height={450}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                {(currentTestimonial.beforeImage || currentTestimonial.afterImage) && (
                  <div className="flex justify-center gap-2">
                    {currentTestimonial.beforeImage && (
                      <button
                        type="button"
                        onClick={() => setShowBeforeAfter('before')}
                        className={`min-h-[44px] rounded-full px-4 py-1.5 text-xs font-bold uppercase ${
                          showBeforeAfter === 'before'
                            ? 'bg-[var(--site-primary)] text-[var(--site-on-primary)]'
                            : 'border border-[var(--site-border)] text-[var(--site-muted)]'
                        }`}
                      >
                        Before
                      </button>
                    )}
                    {currentTestimonial.afterImage && (
                      <button
                        type="button"
                        onClick={() => setShowBeforeAfter('after')}
                        className={`min-h-[44px] rounded-full px-4 py-1.5 text-xs font-bold uppercase ${
                          showBeforeAfter === 'after'
                            ? 'bg-[var(--site-primary)] text-[var(--site-on-primary)]'
                            : 'border border-[var(--site-border)] text-[var(--site-muted)]'
                        }`}
                      >
                        After
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="md:col-span-8 space-y-4">
                <div
                  className="text-sm tracking-widest text-[var(--site-primary-ink)]"
                  aria-label={`${currentTestimonial.rating} out of 5 stars`}
                >
                  {'★'.repeat(Math.max(1, Math.min(5, currentTestimonial.rating || 5)))}
                </div>
                <blockquote className="r-step-1 text-[var(--site-text)] font-medium">
                  &ldquo;{currentTestimonial.text}&rdquo;
                </blockquote>
                <div>
                  <p className="text-sm font-extrabold uppercase tracking-wider text-[var(--site-text)]">
                    {currentTestimonial.name}
                  </p>
                  {currentTestimonial.role && (
                    <p className="text-sm text-[var(--site-primary-ink)] mt-0.5">{currentTestimonial.role}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  {sliderTestimonials.map((t, i) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSlideIdx(i)}
                      aria-label={`Show testimonial ${i + 1}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full"
                    >
                      <span
                        className={`block h-2 rounded-full transition-all ${
                          i === slideIdx % sliderTestimonials.length
                            ? 'w-7 bg-[var(--site-primary)]'
                            : 'w-2 bg-[var(--site-border)]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 8. FACILITIES & GALLERY PREVIEW */}
      <section className="container r-section space-y-8">
        <RevealBlock className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <SectionHeading eyebrow="Facilities" title="Inside The Training Floor" />
          <Link
            href={`${basePath}/gallery`}
            onClick={(e) => {
              if (isPreview && onNavigatePage) {
                e.preventDefault();
                onNavigatePage('gallery');
              }
            }}
            className="inline-flex min-h-[44px] items-center text-sm font-bold uppercase tracking-[0.14em] text-[var(--site-primary-ink)] hover:underline"
          >
            View full gallery →
          </Link>
        </RevealBlock>

        <div className="r-grid-auto" style={{ '--grid-min': '18rem', '--grid-gap': 'var(--space-md)' } as React.CSSProperties}>
          {galleryPreview.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLightboxIdx(idx)}
              className="group relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[var(--site-border)] bg-[var(--site-card)] text-left"
            >
              <img
                src={item.url}
                alt={item.alt || item.caption || `${gymName} facility`}
                width={640}
                height={400}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3.5 text-sm text-white opacity-95">
                <p className="font-semibold">{item.caption || item.category}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 9. CALL-TO-ACTION BANNER */}
      <section className="container pb-[var(--space-2xl)]">
        <RevealBlock className="relative overflow-hidden rounded-3xl border border-[var(--site-primary)]/45 bg-[var(--site-card)] p-6 sm:p-12 text-center space-y-5 shadow-sm">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.22em] text-[var(--site-primary-ink)] mx-auto">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Free Trial Available</span>
          </p>
          <h2
            className="r-step-3 font-black uppercase text-[var(--site-text)] mx-auto"
            style={{ fontFamily: 'var(--site-font-heading)' }}
          >
            Start your journey today
          </h2>
          <p className="mx-auto max-w-xl r-step-0 text-[var(--site-muted)]">
            Book a guided floor tour, meet our head coaches, and get a complimentary workout assessment.
          </p>
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-center gap-3 pt-2">
            <Link
              href={`${basePath}/contact#enquiry`}
              onClick={navigateContact}
              className="lux-cta-btn inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center rounded-lg px-7 py-3.5 text-sm font-extrabold uppercase tracking-[0.12em]"
              style={{ color: 'var(--site-on-primary)' }}
            >
              <span className="lux-cta-shimmer" aria-hidden="true" />
              <span className="relative z-10">START TODAY</span>
            </Link>
            <a
              href={`tel:${phone.replace(/[^\d+]/g, '')}`}
              className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-[var(--site-border)] bg-[var(--site-surface)] px-5 py-3 text-sm font-bold uppercase tracking-wider text-[var(--site-text)] hover:border-[var(--site-primary)]"
            >
              <Phone className="h-4 w-4 text-[var(--site-primary-ink)]" />
              <span>{phone}</span>
            </a>
            {whatsappClean && (
              <a
                href={`https://wa.me/${whatsappClean}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-[var(--site-border)] bg-[var(--site-surface)] px-5 py-3 text-sm font-bold uppercase tracking-wider text-[var(--site-text)] hover:border-[var(--site-primary)]"
              >
                <MessageCircle className="h-4 w-4 text-[var(--site-primary-ink)]" />
                <span>WhatsApp</span>
              </a>
            )}
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-[var(--site-border)] bg-[var(--site-surface)] px-4 py-3 text-sm font-bold uppercase tracking-wider text-[var(--site-text)] hover:border-[var(--site-primary)]"
            >
              <MapPin className="h-4 w-4 text-[var(--site-primary-ink)]" />
              <span>Directions</span>
            </a>
          </div>
        </RevealBlock>
      </section>

      {/* Keyboard-Accessible Trainer Detail Modal */}
      {activeTrainer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeTrainer.name}
          onClick={() => setActiveTrainer(null)}
          className="r-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="r-modal-shell w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--site-primary)]/40 bg-[var(--site-card)] p-5 sm:p-6 space-y-5 text-[var(--site-text)]"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src={activeTrainer.photo || SILHOUETTE_DATA_URL}
                  alt={activeTrainer.photoAlt || activeTrainer.name}
                  width={80}
                  height={100}
                  className="h-24 w-20 shrink-0 rounded-xl border border-[var(--site-primary)]/50 object-cover object-top"
                />
                <div className="min-w-0">
                  <span className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--site-primary-ink)]">
                    {activeTrainer.role}
                  </span>
                  <h3 className="r-step-2 font-black uppercase">{activeTrainer.name}</h3>
                  <p className="text-sm text-[var(--site-muted)]">{activeTrainer.experienceYears}+ years coaching experience</p>
                </div>
              </div>
              <button
                ref={modalCloseRef}
                type="button"
                onClick={() => setActiveTrainer(null)}
                aria-label="Close trainer profile"
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-[var(--site-border)] p-2 text-[var(--site-muted)] hover:text-[var(--site-text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="r-step--1 leading-relaxed text-[var(--site-muted)]">{activeTrainer.bio}</p>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--site-muted)]">
                Specialities &amp; Certifications
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[...activeTrainer.specialities, ...activeTrainer.certifications].map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full border border-[var(--site-primary)]/35 bg-[var(--site-primary)]/10 px-3 py-1 text-xs text-[var(--site-text)]"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 pt-1">
              {(activeTrainer.whatsapp || whatsappClean) && (
                <a
                  href={`https://wa.me/${(activeTrainer.whatsapp || whatsappClean).replace(/\D/g, '')}?text=${encodeURIComponent(`Hi, I want to train with ${activeTrainer.name} at ${gymName}.`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--site-primary)] px-4 py-2.5 text-sm font-bold uppercase text-[var(--site-on-primary)]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Book Session on WhatsApp</span>
                </a>
              )}
              {(() => {
                const trainerInstagramHref = safeHttpUrl(activeTrainer.instagram);
                return trainerInstagramHref ? (
                  <a
                    href={trainerInstagramHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--site-border)] px-4 py-2.5 text-sm font-semibold text-[var(--site-text)] hover:border-[var(--site-primary)]"
                  >
                    <Instagram className="h-4 w-4" />
                    <span>Instagram</span>
                  </a>
                ) : null;
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Gallery Preview Lightbox with swipe */}
      {lightboxIdx !== null && galleryPreview[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Facility photo lightbox"
          onClick={() => setLightboxIdx(null)}
          onTouchStart={(e) => {
            lightboxTouchXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (lightboxTouchXRef.current === null || galleryPreview.length <= 1) return;
            const endX = e.changedTouches[0]?.clientX ?? lightboxTouchXRef.current;
            const dx = endX - lightboxTouchXRef.current;
            lightboxTouchXRef.current = null;
            if (dx > 45) setLightboxIdx((i) => (i === null ? null : (i - 1 + galleryPreview.length) % galleryPreview.length));
            else if (dx < -45) setLightboxIdx((i) => (i === null ? null : (i + 1) % galleryPreview.length));
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/92 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Close lightbox"
            className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <div onClick={(e) => e.stopPropagation()} className="max-h-[90dvh] max-w-4xl w-full space-y-3 overflow-y-auto">
            <img
              src={galleryPreview[lightboxIdx].url}
              alt={galleryPreview[lightboxIdx].alt || galleryPreview[lightboxIdx].caption || gymName}
              width={1200}
              height={750}
              className="max-h-[72dvh] w-full rounded-2xl object-contain"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-white/85">
              <span>{galleryPreview[lightboxIdx].caption}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((i) => (i === null ? null : (i - 1 + galleryPreview.length) % galleryPreview.length))
                  }
                  aria-label="Previous image"
                  className="min-h-[44px] rounded-lg border border-white/20 px-4 py-2"
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIdx((i) => (i === null ? null : (i + 1) % galleryPreview.length))}
                  aria-label="Next image"
                  className="min-h-[44px] rounded-lg border border-white/20 px-4 py-2"
                >
                  Next →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
