import React from 'react';
import { FONT_PAIR_MAP, RADIUS_MAP, WebsiteTheme } from '@/lib/website-types';

const GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Alfa+Slab+One&family=Anton&family=Bebas+Neue&family=Black+Ops+One&family=Caveat:wght@700&family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,600&family=DM+Sans:wght@400;500;700&family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;600&family=Manrope:wght@400;600;700;800&family=Montserrat:ital,wght@0,600;0,700;0,800;0,900;1,800;1,900&family=Oswald:wght@500;600;700&family=Playfair+Display:wght@600;700&family=Roboto+Slab:wght@600;700;800;900&family=Space+Grotesk:wght@500;700&family=Syne:wght@700;800&display=swap';

function parseHex(hex?: string): [number, number, number] | null {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const a = parseHex(hexA) ?? [15, 23, 42];
  const b = parseHex(hexB) ?? [255, 255, 255];
  const t = Math.max(0, Math.min(1, ratioB));
  return rgbToHex(a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t);
}

function relLuminance([r, g, b]: [number, number, number]): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function hexLuminance(hex: string): number {
  const rgb = parseHex(hex);
  return rgb ? relLuminance(rgb) : 0.05;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexLuminance(hexA);
  const l2 = hexLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function ensureReadableColor(fg: string, bg: string, isDarkBg: boolean, minRatio = 4.5): string {
  if (contrastRatio(fg, bg) >= minRatio) return fg;
  const target = isDarkBg ? '#FFFFFF' : '#0F172A';
  for (let step = 0.2; step <= 0.9; step += 0.15) {
    const candidate = mixHex(fg, target, step);
    if (contrastRatio(candidate, bg) >= minRatio) return candidate;
  }
  return target;
}

export function SiteThemeProvider({
  theme,
  children,
}: {
  theme: WebsiteTheme;
  children: React.ReactNode;
}) {
  const fonts = FONT_PAIR_MAP[theme.fontPair] ?? FONT_PAIR_MAP['montserrat-inter'];
  const radius = RADIUS_MAP[theme.radius] ?? RADIUS_MAP.soft;

  const rawBg = parseHex(theme.bgColor) ? theme.bgColor : '#0b0b0d';
  const isDark =
    theme.mode === 'light'
      ? false
      : theme.mode === 'dark'
        ? true
        : hexLuminance(rawBg) < 0.45;

  // Enforce consistent background polarity + safe surface hierarchy
  const bgColor = isDark
    ? hexLuminance(rawBg) < 0.32
      ? rawBg
      : '#0b0b0d'
    : hexLuminance(rawBg) >= 0.48
      ? rawBg
      : '#F8FAFC';

  const surfaceColor = isDark ? mixHex(bgColor, '#1D1D24', 0.45) : mixHex(bgColor, '#E2E8F0', 0.42);
  const cardColor = isDark ? mixHex(bgColor, '#191920', 0.65) : '#FFFFFF';
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.12)';
  const headerBg = isDark ? 'rgba(11, 11, 13, 0.86)' : 'rgba(255, 255, 255, 0.90)';

  const rawText = parseHex(theme.textColor) ? theme.textColor : isDark ? '#F4F3F8' : '#0F172A';
  const rawMuted = parseHex(theme.mutedColor) ? theme.mutedColor : isDark ? '#A1A0B0' : '#475569';
  const textColor = ensureReadableColor(rawText, bgColor, isDark, 4.6);
  const mutedColor = ensureReadableColor(rawMuted, bgColor, isDark, 3.6);

  const primaryColor = parseHex(theme.primaryColor) ? theme.primaryColor : '#a64dff';
  const accentColor = parseHex(theme.accentColor) ? theme.accentColor : '#D1F568';
  const primaryInk = ensureReadableColor(primaryColor, bgColor, isDark, 4.2);
  const accentInk = ensureReadableColor(accentColor, bgColor, isDark, 4.2);
  const onPrimary = hexLuminance(primaryColor) > 0.34 ? '#0B0F17' : '#FFFFFF';

  const vars = {
    '--site-primary': primaryColor,
    '--site-primary-ink': primaryInk,
    '--site-on-primary': onPrimary,
    '--site-accent': accentColor,
    '--site-accent-ink': accentInk,
    '--site-bg': bgColor,
    '--site-surface': surfaceColor,
    '--site-card': cardColor,
    '--site-border': borderColor,
    '--site-header-bg': headerBg,
    '--site-text': textColor,
    '--site-muted': mutedColor,
    '--site-radius': radius,
    '--site-font-heading': fonts.heading,
    '--site-font-body': fonts.body,
    backgroundColor: 'var(--site-bg)',
    color: 'var(--site-text)',
    fontFamily: 'var(--site-font-body)',
  } as React.CSSProperties;

  return (
    <div
      data-site-mode={isDark ? 'dark' : 'light'}
      style={vars}
      className="site-responsive-root min-h-[100dvh] antialiased selection:bg-[var(--site-primary)] selection:text-[var(--site-on-primary)]"
    >
      <link rel="stylesheet" href={GOOGLE_FONTS_URL} />
      {children}
    </div>
  );
}
