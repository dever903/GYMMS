import React from 'react';
import { TemplateProps, WebsiteTheme } from '@/lib/website-types';
import { HeroCanvasTemplate } from '@/templates/hero-canvas/HeroCanvasTemplate';
import { AgencyProTemplate } from '@/templates/agency-pro/AgencyProTemplate';

export interface TemplateRegistryEntry {
  id: string;
  name: string;
  category: string;
  description: string;
  thumbnail: {
    bg: string;
    primary: string;
    accent: string;
    layoutTag: string;
    previewImage?: string;
  };
  supportedSections: Array<'hero' | 'highlights' | 'machines' | 'plans' | 'trainers' | 'testimonials' | 'cta' | 'enquiry'>;
  defaultTheme: WebsiteTheme;
  defaultContent: {
    heroTitle: string;
    heroSubtitle: string;
    ctaText: string;
  };
  Component: React.ComponentType<TemplateProps>;
}

/**
 * 14 Universal Hero Canvas Templates built from the clean hero backgrounds
 * and reference text patterns. Every template supports custom Gym Logo,
 * Gym Name, Headline, Subtitle, CTA, Phone, Colors, Fonts, Machines & Gallery.
 */
export const TEMPLATE_REGISTRY: TemplateRegistryEntry[] = [
  {
    id: 'agency-pro',
    name: 'Agency Pro (5-Page Flagship)',
    category: 'Premium 5-Page Club',
    description: 'Full 5-page athletic website with SVG logo, sticky glass header, 6-card benefits, services, pricing, trainers, FAQs, and 4-column footer.',
    thumbnail: { bg: '#0A0A0A', primary: '#E10600', accent: '#FACC15', layoutTag: 'Agency Pro' },
    supportedSections: ['hero', 'highlights', 'machines', 'plans', 'trainers', 'testimonials', 'enquiry'],
    defaultTheme: {
      primaryColor: '#E10600',
      accentColor: '#FACC15',
      bgColor: '#0A0A0A',
      textColor: '#F8FAFC',
      mutedColor: '#A1A1AA',
      fontPair: 'bebas-inter',
      radius: 'sharp',
      buttonStyle: 'solid',
    },
    defaultContent: {
      heroTitle: 'Build Strength. Build Discipline.',
      heroSubtitle: 'Commercial-grade equipment, certified trainers, and structured programs built for real transformation.',
      ctaText: 'Start Your Journey',
    },
    Component: AgencyProTemplate,
  },
  {
    id: 'violet-bike',
    name: 'Violet Geo — Cycling Hero',
    category: 'Personal Training',
    description: 'Dark geometric circles with electric violet headline, skewed CTA, and call line.',
    thumbnail: { bg: '#0D0D0F', primary: '#B400FF', accent: '#D1F568', layoutTag: 'Violet Bike', previewImage: '/template-previews/violet-geometric.jpg' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#B400FF',
      accentColor: '#D1F568',
      bgColor: '#0D0D0F',
      textColor: '#F8FAFC',
      mutedColor: '#9CA3AF',
      fontPair: 'montserrat-inter',
      radius: 'sharp',
      buttonStyle: 'solid',
    },
    defaultContent: {
      heroTitle: 'TRAIN\nYOUR BODY',
      heroSubtitle: 'Personal training, strength conditioning, and structured weekly coaching.',
      ctaText: 'START TODAY',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'magenta-amber-split',
    name: 'Magenta–Amber Diagonal Split',
    category: 'Personal Training',
    description: 'Diagonal athlete split with magenta-to-amber gradient headline and CTA.',
    thumbnail: { bg: '#0B0B0D', primary: '#E100FF', accent: '#FFD000', layoutTag: 'Diagonal Split', previewImage: '/template-previews/diagonal-gradient.jpg' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#E100FF',
      accentColor: '#FFD000',
      bgColor: '#0B0B0D',
      textColor: '#F8FAFC',
      mutedColor: '#9CA3AF',
      fontPair: 'montserrat-inter',
      radius: 'soft',
      buttonStyle: 'solid',
    },
    defaultContent: {
      heroTitle: 'PERSONAL TRAINER\n& FITNESS PROGRAM',
      heroSubtitle: 'Structured strength cycles, fat loss coaching, and tracked progress.',
      ctaText: 'READ MORE',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'hot-pink-kettlebell',
    name: 'Hot Pink Kettlebell Split',
    category: 'Strength & Studio',
    description: 'Action photo fade on the left with bold hot-pink headline and pill CTA on the right.',
    thumbnail: { bg: '#050507', primary: '#FF008C', accent: '#FFFFFF', layoutTag: 'Pink Split', previewImage: '/template-previews/hot-pink-split.jpg' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#FF008C',
      accentColor: '#F472B6',
      bgColor: '#050507',
      textColor: '#F8FAFC',
      mutedColor: '#94A3B8',
      fontPair: 'montserrat-inter',
      radius: 'round',
      buttonStyle: 'pill',
    },
    defaultContent: {
      heroTitle: 'FITNESS GYM\nMAKE YOUR BODY STRONGER',
      heroSubtitle: 'Kettlebell conditioning, functional strength, and guided sessions.',
      ctaText: 'READ MORE',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'acid-lime-athlete',
    name: 'Acid Lime Bodybuilding',
    category: 'Bodybuilding',
    description: 'Monochrome athlete hero with high-contrast acid lime headline.',
    thumbnail: { bg: '#0A0A0B', primary: '#D8FF00', accent: '#FFFFFF', layoutTag: 'Acid Lime', previewImage: '/template-previews/acid-lime-dark.jpg' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#D8FF00',
      accentColor: '#D8FF00',
      bgColor: '#0A0A0B',
      textColor: '#F8FAFC',
      mutedColor: '#94A3B8',
      fontPair: 'anton-inter',
      radius: 'round',
      buttonStyle: 'pill',
    },
    defaultContent: {
      heroTitle: "GET FIT.\nDON'T QUIT",
      heroSubtitle: 'Heavy hypertrophy machines, calibrated plates, and strength coaching.',
      ctaText: 'LEARN MORE',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'crimson-grunge',
    name: 'Crimson Charcoal Grunge',
    category: 'Athletic & Functional',
    description: 'Tilted monochrome athlete card on left with bold crimson headline on right.',
    thumbnail: { bg: '#1A1A1A', primary: '#D91E2A', accent: '#FBBF24', layoutTag: 'Crimson Grunge', previewImage: '/template-previews/crimson-grunge.jpg' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#D91E2A',
      accentColor: '#FBBF24',
      bgColor: '#1A1A1A',
      textColor: '#F8FAFC',
      mutedColor: '#A1A1AA',
      fontPair: 'anton-inter',
      radius: 'sharp',
      buttonStyle: 'solid',
    },
    defaultContent: {
      heroTitle: 'WORKOUT\nFOR ALL',
      heroSubtitle: 'Strength, functional conditioning, and personal coaching under one roof.',
      ctaText: 'JOIN MEMBERSHIP',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'emerald-cream-band',
    name: 'Emerald & Cream Brutalist',
    category: 'Strength & Conditioning',
    description: 'Cream canvas with dark horizontal band and bold emerald headline.',
    thumbnail: { bg: '#F4EFE6', primary: '#00E676', accent: '#191919', layoutTag: 'Contrast Band', previewImage: '/template-previews/emerald-cream.jpg' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#00E676',
      accentColor: '#A7F3D0',
      bgColor: '#191919',
      textColor: '#F8FAFC',
      mutedColor: '#A1A1AA',
      fontPair: 'alfa-slab',
      radius: 'sharp',
      buttonStyle: 'solid',
    },
    defaultContent: {
      heroTitle: 'JUST BE\nSTRONG',
      heroSubtitle: 'Heavy free weights, battle ropes, and no-nonsense coaching.',
      ctaText: 'Read More',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'cyan-emerald-ring',
    name: 'Cyan–Emerald Spotlight',
    category: 'Athletic & Studio',
    description: 'Glowing emerald spotlight ring on right with bold left headline.',
    thumbnail: { bg: '#050709', primary: '#00F59B', accent: '#0066FF', layoutTag: 'Spotlight Ring', previewImage: '/template-previews/cyan-spotlight.jpg' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#00F59B',
      accentColor: '#0066FF',
      bgColor: '#050709',
      textColor: '#F8FAFC',
      mutedColor: '#94A3B8',
      fontPair: 'montserrat-inter',
      radius: 'soft',
      buttonStyle: 'solid',
    },
    defaultContent: {
      heroTitle: 'TRAIN HARD,\nSTAY STRONG',
      heroSubtitle: 'High-energy coaching, dedicated strength zones, and flexible memberships.',
      ctaText: 'READ MORE',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'purple-barbell-slash',
    name: 'Purple Barbell Slash',
    category: 'Personal Training',
    description: 'Vibrant purple-magenta diagonal slash with italic display typography.',
    thumbnail: { bg: '#1A0B2E', primary: '#E879F9', accent: '#A855F7', layoutTag: 'Barbell Slash', previewImage: '/template-previews/purple-barbell-slash.jpg' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#E879F9',
      accentColor: '#A855F7',
      bgColor: '#1A0B2E',
      textColor: '#F8FAFC',
      mutedColor: '#C4B5FD',
      fontPair: 'montserrat-inter',
      radius: 'round',
      buttonStyle: 'pill',
    },
    defaultContent: {
      heroTitle: 'PERSONAL\nTRAINER',
      heroSubtitle: 'Olympic lifting, strength programming, and 1-on-1 personal coaching.',
      ctaText: 'GET INFO',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'volt-lime-halftone',
    name: 'Volt Lime Halftone',
    category: 'Athletic & Functional',
    description: 'Charcoal textured surface with kettlebell cutout and volt-lime pill CTA.',
    thumbnail: { bg: '#1F1F21', primary: '#D6FF00', accent: '#FFFFFF', layoutTag: 'Volt Halftone', previewImage: '/template-previews/volt-halftone.jpg' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#D6FF00',
      accentColor: '#D6FF00',
      bgColor: '#1F1F21',
      textColor: '#F8FAFC',
      mutedColor: '#A1A1AA',
      fontPair: 'syne-inter',
      radius: 'round',
      buttonStyle: 'pill',
    },
    defaultContent: {
      heroTitle: 'GET THE BODY\nYOU WANT',
      heroSubtitle: 'Kettlebell circuits, metabolic conditioning, and personal coaching.',
      ctaText: 'JOIN NOW',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'green-brush-right',
    name: 'Green Brush Sport Split',
    category: 'Sport & Conditioning',
    description: 'Jagged white-and-dark brush split with lime green athletic headline on right.',
    thumbnail: { bg: '#FFFFFF', primary: '#65D000', accent: '#111827', layoutTag: 'Brush Right', previewImage: '/template-previews/green-brush-banner.jpg' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#65D000',
      accentColor: '#BEF264',
      bgColor: '#111827',
      textColor: '#F8FAFC',
      mutedColor: '#9CA3AF',
      fontPair: 'blackops-inter',
      radius: 'sharp',
      buttonStyle: 'solid',
    },
    defaultContent: {
      heroTitle: 'NEVER GIVE UP\nBECOME STRONGER',
      heroSubtitle: 'Speed, endurance, and strength training for every fitness level.',
      ctaText: 'CALL NOW',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'green-bench-left',
    name: 'Green Bench Press Split',
    category: 'Strength & Conditioning',
    description: 'White-to-dark diagonal brush split with bold green CTAs on left.',
    thumbnail: { bg: '#F8FAFC', primary: '#22C55E', accent: '#18181B', layoutTag: 'Bench Left', previewImage: '/template-previews/sport-bench-split.jpg' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#22C55E',
      accentColor: '#86EFAC',
      bgColor: '#111827',
      textColor: '#F8FAFC',
      mutedColor: '#9CA3AF',
      fontPair: 'blackops-inter',
      radius: 'round',
      buttonStyle: 'pill',
    },
    defaultContent: {
      heroTitle: 'GET IN SHAPE\nBECOME STRONGER',
      heroSubtitle: 'Bench, squat, deadlift, and guided strength progression.',
      ctaText: 'JOIN OUR GYM',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'violet-kettlebell',
    name: 'Violet Geo — Kettlebell',
    category: 'Personal Training',
    description: 'Clean violet geometric hero with overhead kettlebell athlete on right.',
    thumbnail: { bg: '#0D0D0F', primary: '#B400FF', accent: '#D1F568', layoutTag: 'Violet Kettlebell', previewImage: '/hero-canvases/violet-kettlebell.png' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#B400FF',
      accentColor: '#D1F568',
      bgColor: '#0D0D0F',
      textColor: '#F8FAFC',
      mutedColor: '#9CA3AF',
      fontPair: 'montserrat-inter',
      radius: 'sharp',
      buttonStyle: 'solid',
    },
    defaultContent: {
      heroTitle: 'TRAIN YOUR BODY\nNEVER GIVE UP!',
      heroSubtitle: 'Personal coaching, kettlebell strength, and custom transformation plans.',
      ctaText: 'START TODAY',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'violet-box-squat',
    name: 'Violet Geo — Box Squat',
    category: 'Personal Training',
    description: 'Clean violet geometric hero with box-squat athlete on right.',
    thumbnail: { bg: '#0D0D0F', primary: '#B400FF', accent: '#D1F568', layoutTag: 'Violet Box Squat', previewImage: '/hero-canvases/violet-box-squat.png' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#B400FF',
      accentColor: '#D1F568',
      bgColor: '#0D0D0F',
      textColor: '#F8FAFC',
      mutedColor: '#9CA3AF',
      fontPair: 'montserrat-inter',
      radius: 'sharp',
      buttonStyle: 'solid',
    },
    defaultContent: {
      heroTitle: 'TRAIN\nYOUR BODY',
      heroSubtitle: 'Lower-body power, functional conditioning, and dedicated coaching.',
      ctaText: 'JOIN US!',
    },
    Component: HeroCanvasTemplate,
  },
  {
    id: 'violet-barbell-squat',
    name: 'Violet Geo — Barbell Squat',
    category: 'Strength & Performance',
    description: 'Clean violet geometric hero with barbell squat athlete on right.',
    thumbnail: { bg: '#0D0D0F', primary: '#B400FF', accent: '#D1F568', layoutTag: 'Violet Barbell', previewImage: '/hero-canvases/violet-barbell-squat.png' },
    supportedSections: ['hero', 'machines', 'plans', 'enquiry'],
    defaultTheme: {
      primaryColor: '#B400FF',
      accentColor: '#D1F568',
      bgColor: '#0D0D0F',
      textColor: '#F8FAFC',
      mutedColor: '#9CA3AF',
      fontPair: 'montserrat-inter',
      radius: 'sharp',
      buttonStyle: 'solid',
    },
    defaultContent: {
      heroTitle: 'TRAIN HARD\nARE YOU READY?',
      heroSubtitle: 'Barbell strength, squat racks, and progressive coaching.',
      ctaText: 'START TODAY',
    },
    Component: HeroCanvasTemplate,
  },
];

export function getTemplateEntry(templateId?: string | null): TemplateRegistryEntry {
  return TEMPLATE_REGISTRY.find((t) => t.id === templateId) ?? TEMPLATE_REGISTRY[0];
}
