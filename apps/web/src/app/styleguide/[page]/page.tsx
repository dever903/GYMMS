'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { HeroCanvasTemplate } from '@/templates/hero-canvas/HeroCanvasTemplate';
import { DEFAULT_WEEKLY_TIMINGS } from '@/components/site/LuxurySiteFooter';
import type { SiteData, WebsitePageKey } from '@/lib/website-types';

const DEMO_SITE_DATA: SiteData = {
  gymProfile: {
    slug: 'royal',
    name: 'ROYAL',
    tagline: 'STRENGTH · CONDITIONING · COACHING',
    logo: '',
    favicon: '',
    city: 'Gurugram',
    phone: '+91 98765 43210',
    email: 'hello@royalfitness.in',
    address: '42 Ironwood Avenue, Sector 18, Gurugram, Haryana 122001',
  },
  websiteConfig: {
    templateId: 'violet-bike',
    customDomain: null,
    publishedAt: '2026-12-01T00:00:00Z',
    theme: {
      mode: 'light',
      primaryColor: '#FF008C',
      accentColor: '#7C3AED',
      bgColor: '#FFFFFF',
      textColor: '#0F172A',
      mutedColor: '#475569',
      fontPair: 'montserrat-inter',
      radius: 'round',
      buttonStyle: 'pill',
    },
    pages: {
      home: true,
      machines: true,
      gallery: true,
      about: true,
      contact: true,
    },
    homeSections: [],
    hero: {
      title: 'TRAIN\nYOUR BODY',
      subtitle: 'Kettlebell conditioning, functional strength, and guided coaching sessions.',
      ctaText: 'START TODAY',
      ctaLink: '#enquiry',
      image: '/hero-canvases/violet-bike.png',
    },
    about: {
      image: '/hero-canvases/hot-pink-kettlebell.png',
      establishedYear: '2016',
      establishedBadge: 'Established 2016',
      storyEyebrow: 'Our Story',
      storyHeading: 'ROYAL — Built For Real Progress',
      missionLabel: 'Our Mission',
      mission: 'To build lifelong strength, disciplined habits, and measurable athletic progress for every member.',
      text: 'ROYAL combines calibrated strength machines, dedicated conditioning turf, and attentive coaching so every member progresses safely.',
      stats: [
        { id: 's1', value: '2,500+', label: 'Happy Members' },
        { id: 's2', value: '14+', label: 'Expert Trainers' },
        { id: 's3', value: '65+', label: 'Pro Machines' },
        { id: 's4', value: '10+', label: 'Years Experience' },
      ],
      values: [
        { id: 'v1', title: 'Strength', text: 'Progressive compound lifting.' },
        { id: 'v2', title: 'Conditioning', text: 'Structured energy-system work.' },
        { id: 'v3', title: 'Coaching', text: 'Daily technique feedback.' },
      ],
    },
    timings: DEFAULT_WEEKLY_TIMINGS,
    socialLinks: {
      instagram: 'https://instagram.com',
      facebook: '',
      youtube: 'https://youtube.com',
      whatsapp: '919876543210',
      x: '',
      mapsUrl: 'https://maps.google.com/?q=Gurugram+Sector+18',
    },
    contact: {
      phone: '+91 98765 43210',
      email: 'hello@royalfitness.in',
      address: '42 Ironwood Avenue, Sector 18, Gurugram, Haryana 122001',
      mapEmbedUrl: '',
    },
    seo: { title: 'ROYAL Gym', description: 'Strength & conditioning club', ogImage: '' },
  },
  plans: [
    { id: 'p1', name: 'Monthly Transformation', planType: 'MONTHLY', price: 2499, durationDays: 30, featured: false, description: 'Full floor + coaching check-ins' },
    { id: 'p2', name: 'Quarterly Pro', planType: 'QUARTERLY', price: 6499, durationDays: 90, featured: true, description: 'Includes personalized diet review' },
    { id: 'p3', name: 'Annual Elite', planType: 'ANNUAL', price: 18999, durationDays: 365, featured: false, description: 'Full year access + mobility sessions' },
  ],
  trainers: [
    { id: 'tr1', name: 'Vikram Rathore', speciality: 'Strength & Hypertrophy', photo: '', experienceYears: 9 },
    { id: 'tr2', name: 'Ananya Sen', speciality: 'Metabolic Conditioning', photo: '', experienceYears: 6 },
  ],
  machines: [
    { id: 'm1', name: 'Plate-Loaded Squat Press', category: 'Strength', muscleGroup: 'Legs', description: 'Heavy-duty linear bearing sled press.', image: '/hero-canvases/violet-barbell-squat.png', order: 0 },
    { id: 'm2', name: 'Dual Adjustable Pulley', category: 'Functional', muscleGroup: 'Full Body', description: 'Smooth 2:1 cable ratio stacks.', image: '/hero-canvases/violet-kettlebell.png', order: 1 },
    { id: 'm3', name: 'Commercial Spin Bike', category: 'Cardio', muscleGroup: 'Endurance', description: 'Belt-drive studio cycle.', image: '/hero-canvases/violet-bike.png', order: 2 },
  ],
  gallery: [
    { id: 'g1', url: '/hero-canvases/hot-pink-kettlebell.png', caption: 'Kettlebell & Functional Studio', category: 'Workout', order: 0, visible: true },
    { id: 'g2', url: '/hero-canvases/violet-box-squat.png', caption: 'Lower Body Strength Zone', category: 'Machines', order: 1, visible: true },
    { id: 'g3', url: '/hero-canvases/magenta-amber-split.png', caption: 'Personal Coaching Bay', category: 'Floor', order: 2, visible: true },
  ],
  testimonials: [
    { id: 'ts1', name: 'Aarav Verma', text: 'Dropped body fat while gaining measurable strength every month.', rating: 5, photo: '', visible: true, order: 0 },
    { id: 'ts2', name: 'Meera Nair', text: 'Clean equipment and zero crowding during morning peak hours.', rating: 5, photo: '', visible: true, order: 1 },
    { id: 'ts3', name: 'Rohan Kulkarni', text: 'Consistent coaching accountability kept me going for a full year.', rating: 5, photo: '', visible: true, order: 2 },
  ],
};

const VALID_PAGES = new Set<WebsitePageKey>(['home', 'machines', 'gallery', 'about', 'contact']);

export default function StyleguideTemplatePage() {
  const params = useParams<{ page?: string }>();
  const rawPage = String(params?.page || 'home').toLowerCase() as WebsitePageKey;
  const page: WebsitePageKey = VALID_PAGES.has(rawPage) ? rawPage : 'home';

  return (
    <HeroCanvasTemplate
      data={DEMO_SITE_DATA}
      page={page}
      basePath="/styleguide"
    />
  );
}
