import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from './prisma';

const WEBSITE_STATE_FILE = path.resolve(process.cwd(), '.dev-website-state.json');

function isPersistEnabled(): boolean {
  return !process.env.VITEST && process.env.DEV_IN_MEMORY_DB === 'true';
}

function isDbMode(): boolean {
  return !process.env.VITEST && process.env.DEV_IN_MEMORY_DB !== 'true';
}

export interface WebsiteTheme {
  mode?: 'dark' | 'light';
  primaryColor: string;
  accentColor: string;
  bgColor: string;
  textColor: string;
  mutedColor: string;
  fontPair: string;
  radius: 'sharp' | 'soft' | 'round';
  buttonStyle: 'solid' | 'outline' | 'pill';
}

export interface WebsitePagesConfig {
  home: boolean;
  machines: boolean;
  gallery: boolean;
  about: boolean;
  contact: boolean;
}

export interface WebsiteHomeSection {
  id: string;
  type: 'hero' | 'highlights' | 'machines' | 'plans' | 'trainers' | 'testimonials' | 'cta' | 'enquiry';
  label: string;
  visible: boolean;
  order: number;
  content?: Record<string, unknown>;
}

export interface WebsiteHero {
  title: string;
  subtitle: string;
  image: string;
  ctaText: string;
  ctaLink: string;
}

export interface WebsiteAbout {
  text: string;
  image: string;
  stats: Array<{ id: string; label: string; value: string }>;
  values: Array<{ id: string; title: string; text: string }>;
}

export interface WebsiteTestimonial {
  id: string;
  name: string;
  text: string;
  rating: number;
  photo: string;
  visible: boolean;
  order: number;
}

export interface WebsiteGalleryItem {
  id: string;
  url: string;
  caption: string;
  category: string;
  order: number;
  visible: boolean;
}

export interface WebsiteTiming {
  day: string;
  open: string;
  close: string;
  closed: boolean;
}

export interface WebsiteSocialLinks {
  instagram: string;
  facebook: string;
  youtube: string;
  whatsapp: string;
  x: string;
  mapsUrl: string;
}

export interface WebsiteContact {
  phone: string;
  email: string;
  address: string;
  mapEmbedUrl: string;
}

export interface WebsiteBranding {
  displayName?: string;
  logo: string;
  favicon: string;
  tagline: string;
}

export interface WebsiteSeo {
  title: string;
  description: string;
  ogImage: string;
}

export interface WebsiteContentConfig {
  templateId: string;
  theme: WebsiteTheme;
  pages: WebsitePagesConfig;
  homeSections: WebsiteHomeSection[];
  hero: WebsiteHero;
  about: WebsiteAbout;
  testimonials: WebsiteTestimonial[];
  galleryItems: WebsiteGalleryItem[];
  timings: WebsiteTiming[];
  socialLinks: WebsiteSocialLinks;
  contact: WebsiteContact;
  branding: WebsiteBranding;
  seo: WebsiteSeo;
  hiddenTrainerIds: string[];
  trainerOrder: string[];
  hiddenPlanIds: string[];
  featuredPlanIds: string[];
  planOrder: string[];
  machineCategories?: string[];
  machineParts?: string[];
}

export interface GymWebsiteConfigRecord extends WebsiteContentConfig {
  gymId: string;
  gymCode: string | null;
  customDomain: string | null;
  domainVerified: boolean;
  isPublished: boolean;
  editUnlockedAfterPublish?: boolean;
  draftConfig: WebsiteContentConfig | null;
  publishedAt: string | null;
  updatedAt: string;
}

export interface GymMachineRecord {
  id: string;
  gymId: string;
  gymCode: string | null;
  name: string;
  category: string;
  muscleGroup: string;
  description: string;
  image: string;
  order: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_TIMINGS: WebsiteTiming[] = [
  { day: 'Monday', open: '05:30', close: '22:00', closed: false },
  { day: 'Tuesday', open: '05:30', close: '22:00', closed: false },
  { day: 'Wednesday', open: '05:30', close: '22:00', closed: false },
  { day: 'Thursday', open: '05:30', close: '22:00', closed: false },
  { day: 'Friday', open: '05:30', close: '22:00', closed: false },
  { day: 'Saturday', open: '06:00', close: '21:00', closed: false },
  { day: 'Sunday', open: '07:00', close: '13:00', closed: false },
];

const DEFAULT_SECTIONS: WebsiteHomeSection[] = [
  { id: 'sec_hero', type: 'hero', label: 'Hero Banner', visible: true, order: 0 },
  { id: 'sec_highlights', type: 'highlights', label: 'Key Highlights', visible: true, order: 1 },
  { id: 'sec_machines', type: 'machines', label: 'Equipment & Machines', visible: true, order: 2 },
  { id: 'sec_plans', type: 'plans', label: 'Membership Plans', visible: true, order: 3 },
  { id: 'sec_trainers', type: 'trainers', label: 'Coaching Team', visible: true, order: 4 },
  { id: 'sec_testimonials', type: 'testimonials', label: 'Member Stories', visible: true, order: 5 },
  { id: 'sec_cta', type: 'cta', label: 'Free Trial Callout', visible: true, order: 6 },
  { id: 'sec_enquiry', type: 'enquiry', label: 'Quick Enquiry Form', visible: true, order: 7 },
];

export function createDefaultWebsiteContent(gymName = 'Our Fitness Club'): WebsiteContentConfig {
  return {
    templateId: 'dark-athletic',
    theme: {
      mode: 'dark',
      primaryColor: '#a64dff',
      accentColor: '#D1F568',
      bgColor: '#0b0b0d',
      textColor: '#F4F3F8',
      mutedColor: '#A1A0B0',
      fontPair: 'bebas-inter',
      radius: 'soft',
      buttonStyle: 'solid',
    },
    pages: {
      home: true,
      machines: true,
      gallery: true,
      about: true,
      contact: true,
    },
    homeSections: DEFAULT_SECTIONS.map((s) => ({ ...s })),
    hero: {
      title: `Train Harder at ${gymName}`,
      subtitle: 'Strength equipment, certified coaches, and structured programs built for real progress.',
      image: '',
      ctaText: 'Book a Free Trial',
      ctaLink: '#enquiry',
    },
    about: {
      text: `${gymName} combines calibrated strength machines, dedicated conditioning turf, and attentive coaching so every member progresses safely.`,
      image: '',
      stats: [
        { id: 'st_1', label: 'Sq. Ft. Floor', value: '6,500+' },
        { id: 'st_2', label: 'Pro Machines', value: '45+' },
        { id: 'st_3', label: 'Certified Coaches', value: '8' },
      ],
      values: [
        { id: 'val_1', title: 'Form First', text: 'Every program begins with movement screening and technique coaching.' },
        { id: 'val_2', title: 'Zero Crowds', text: 'Smart floor layout and peak-hour capacity management.' },
      ],
    },
    testimonials: [],
    galleryItems: [],
    timings: DEFAULT_TIMINGS.map((t) => ({ ...t })),
    socialLinks: {
      instagram: '',
      facebook: '',
      youtube: '',
      whatsapp: '',
      x: '',
      mapsUrl: '',
    },
    contact: {
      phone: '',
      email: '',
      address: '',
      mapEmbedUrl: '',
    },
    branding: {
      logo: '',
      favicon: '',
      tagline: 'Strength · Conditioning · Coaching',
    },
    seo: {
      title: `${gymName} — Strength, Conditioning & Personal Training`,
      description: `Join ${gymName} for modern strength equipment, certified trainers, and flexible membership plans.`,
      ogImage: '',
    },
    hiddenTrainerIds: [],
    trainerOrder: [],
    hiddenPlanIds: [],
    featuredPlanIds: [],
    planOrder: [],
    machineCategories: ['Strength', 'Cardio', 'Free Weights', 'Cable', 'Functional'],
    machineParts: ['Full Body', 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'],
  };
}

const state: {
  configs: GymWebsiteConfigRecord[];
  machines: GymMachineRecord[];
} = {
  configs: [],
  machines: [],
};

function persist(): void {
  if (!isPersistEnabled()) return;
  try {
    fs.writeFileSync(WEBSITE_STATE_FILE, JSON.stringify(state), 'utf8');
  } catch {
    // ignore dev persistence error
  }
}

function hydrate(): void {
  if (!isPersistEnabled()) return;
  try {
    if (!fs.existsSync(WEBSITE_STATE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(WEBSITE_STATE_FILE, 'utf8'));
    if (Array.isArray(raw?.configs)) state.configs = raw.configs;
    if (Array.isArray(raw?.machines)) state.machines = raw.machines;
  } catch {
    // ignore
  }
}

hydrate();

function syncConfigToDb(rec: GymWebsiteConfigRecord): void {
  if (!isDbMode()) return;
  const draftPayload = {
    ...(rec.draftConfig ?? {}),
    _meta: {
      editUnlockedAfterPublish: Boolean(rec.editUnlockedAfterPublish),
      domainVerified: Boolean(rec.domainVerified),
      gymCode: rec.gymCode ?? null,
    },
  };
  void prisma.gymWebsiteConfig
    .upsert({
      where: { gymId: rec.gymId },
      create: {
        gymId: rec.gymId,
        templateId: rec.templateId,
        customDomain: rec.customDomain,
        theme: rec.theme as any,
        pages: rec.pages as any,
        homeSections: rec.homeSections as any,
        hero: rec.hero as any,
        about: rec.about as any,
        testimonials: rec.testimonials as any,
        galleryItems: rec.galleryItems as any,
        timings: rec.timings as any,
        socialLinks: rec.socialLinks as any,
        contact: rec.contact as any,
        branding: rec.branding as any,
        seo: rec.seo as any,
        isPublished: rec.isPublished,
        draftConfig: draftPayload as any,
        publishedAt: rec.publishedAt ? new Date(rec.publishedAt) : null,
      },
      update: {
        templateId: rec.templateId,
        customDomain: rec.customDomain,
        theme: rec.theme as any,
        pages: rec.pages as any,
        homeSections: rec.homeSections as any,
        hero: rec.hero as any,
        about: rec.about as any,
        testimonials: rec.testimonials as any,
        galleryItems: rec.galleryItems as any,
        timings: rec.timings as any,
        socialLinks: rec.socialLinks as any,
        contact: rec.contact as any,
        branding: rec.branding as any,
        seo: rec.seo as any,
        isPublished: rec.isPublished,
        draftConfig: draftPayload as any,
        publishedAt: rec.publishedAt ? new Date(rec.publishedAt) : null,
      },
    })
    .catch((err) => {
      console.warn('[WebsiteStore] Failed to persist config to DB:', err instanceof Error ? err.message : err);
    });
}

function syncMachineToDb(m: GymMachineRecord): void {
  if (!isDbMode()) return;
  void prisma.gymMachine
    .upsert({
      where: { id: m.id },
      create: {
        id: m.id,
        gymId: m.gymId,
        name: m.name,
        category: m.category,
        muscleGroup: m.muscleGroup,
        description: m.description,
        image: m.image || null,
        sortOrder: m.order,
        isActive: m.isActive,
      },
      update: {
        name: m.name,
        category: m.category,
        muscleGroup: m.muscleGroup,
        description: m.description,
        image: m.image || null,
        sortOrder: m.order,
        isActive: m.isActive,
      },
    })
    .catch((err) => {
      console.warn('[WebsiteStore] Failed to persist machine to DB:', err instanceof Error ? err.message : err);
    });
}

export async function hydrateWebsiteStoreFromDb(): Promise<void> {
  if (!isDbMode()) return;
  try {
    const [configs, machines, gyms] = await Promise.all([
      prisma.gymWebsiteConfig.findMany(),
      prisma.gymMachine.findMany({ orderBy: { sortOrder: 'asc' } }),
      prisma.gym.findMany({ select: { id: true, name: true, gymCode: true } }),
    ]);
    const gymMap = new Map(gyms.map((g) => [g.id, g]));

    if (configs.length > 0) {
      state.configs = configs.map((c) => {
        const g = gymMap.get(c.gymId);
        const defaults = createDefaultWebsiteContent(g?.name);
        const rawDraft = (c.draftConfig as any) || {};
        const meta = rawDraft._meta || {};
        const { _meta, ...cleanDraft } = rawDraft;
        const draftConfig: WebsiteContentConfig = {
          ...defaults,
          ...cleanDraft,
        };
        return {
          gymId: c.gymId,
          gymCode: g?.gymCode ?? meta.gymCode ?? null,
          templateId: c.templateId || defaults.templateId,
          theme: (c.theme as any) || defaults.theme,
          pages: (c.pages as any) || defaults.pages,
          homeSections: (c.homeSections as any) || defaults.homeSections,
          hero: (c.hero as any) || defaults.hero,
          about: (c.about as any) || defaults.about,
          testimonials: (c.testimonials as any) || defaults.testimonials,
          galleryItems: (c.galleryItems as any) || defaults.galleryItems,
          timings: (c.timings as any) || defaults.timings,
          socialLinks: (c.socialLinks as any) || defaults.socialLinks,
          contact: (c.contact as any) || defaults.contact,
          branding: (c.branding as any) || defaults.branding,
          seo: (c.seo as any) || defaults.seo,
          hiddenTrainerIds: draftConfig.hiddenTrainerIds ?? [],
          trainerOrder: draftConfig.trainerOrder ?? [],
          hiddenPlanIds: draftConfig.hiddenPlanIds ?? [],
          featuredPlanIds: draftConfig.featuredPlanIds ?? [],
          planOrder: draftConfig.planOrder ?? [],
          machineCategories: draftConfig.machineCategories ?? defaults.machineCategories,
          machineParts: draftConfig.machineParts ?? defaults.machineParts,
          customDomain: c.customDomain ?? null,
          domainVerified: Boolean(meta.domainVerified),
          isPublished: c.isPublished,
          editUnlockedAfterPublish: Boolean(meta.editUnlockedAfterPublish),
          draftConfig,
          publishedAt: c.publishedAt ? c.publishedAt.toISOString() : null,
          updatedAt: c.updatedAt.toISOString(),
        };
      });
    }

    if (machines.length > 0) {
      state.machines = machines.map((m) => ({
        id: m.id,
        gymId: m.gymId,
        gymCode: gymMap.get(m.gymId)?.gymCode ?? null,
        name: m.name,
        category: m.category,
        muscleGroup: m.muscleGroup,
        description: m.description,
        image: m.image ?? '',
        order: m.sortOrder,
        isActive: m.isActive,
        createdAt: m.createdAt.toISOString(),
        updatedAt: m.updatedAt.toISOString(),
      }));
    }
  } catch (err) {
    console.warn('[WebsiteStore] DB hydration skipped/failed:', err instanceof Error ? err.message : err);
  }
}

export function getOrCreateWebsiteConfig(
  gymId: string,
  gymName?: string,
  gymCode?: string | null
): GymWebsiteConfigRecord {
  let existing = state.configs.find((c) => c.gymId === gymId);
  if (!existing) {
    const defaults = createDefaultWebsiteContent(gymName);
    existing = {
      gymId,
      gymCode: gymCode || null,
      ...defaults,
      customDomain: null,
      domainVerified: false,
      isPublished: false,
      editUnlockedAfterPublish: false,
      draftConfig: defaults,
      publishedAt: null,
      updatedAt: new Date().toISOString(),
    };
    state.configs.push(existing);
    persist();
    syncConfigToDb(existing);
  } else if (!existing.gymCode && gymCode) {
    // Bind lifetime 6-digit gym code once assigned; never overwrite once locked
    existing.gymCode = gymCode;
    for (const m of state.machines) {
      if (m.gymId === gymId && !m.gymCode) m.gymCode = gymCode;
    }
    persist();
  }
  return existing;
}

export function saveWebsiteDraft(
  gymId: string,
  patch: Partial<WebsiteContentConfig> & { customDomain?: string | null },
  gymName?: string,
  gymCode?: string | null
): GymWebsiteConfigRecord {
  const rec = getOrCreateWebsiteConfig(gymId, gymName, gymCode);
  if (rec.gymCode && gymCode && rec.gymCode !== gymCode) {
    throw new Error('GYM_CODE_MISMATCH');
  }
  const currentDraft: WebsiteContentConfig = rec.draftConfig ?? {
    templateId: rec.templateId,
    theme: rec.theme,
    pages: rec.pages,
    homeSections: rec.homeSections,
    hero: rec.hero,
    about: rec.about,
    testimonials: rec.testimonials,
    galleryItems: rec.galleryItems,
    timings: rec.timings,
    socialLinks: rec.socialLinks,
    contact: rec.contact,
    branding: rec.branding,
    seo: rec.seo,
    hiddenTrainerIds: rec.hiddenTrainerIds,
    trainerOrder: rec.trainerOrder,
    hiddenPlanIds: rec.hiddenPlanIds,
    featuredPlanIds: rec.featuredPlanIds,
    planOrder: rec.planOrder,
    machineCategories: rec.machineCategories ?? ['Strength', 'Cardio', 'Free Weights', 'Cable', 'Functional'],
    machineParts: rec.machineParts ?? ['Full Body', 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'],
  };

  const { customDomain, ...contentPatch } = patch;
  const nextDraft: WebsiteContentConfig = {
    ...currentDraft,
    ...contentPatch,
    theme: contentPatch.theme ? { ...currentDraft.theme, ...contentPatch.theme } : currentDraft.theme,
    pages: contentPatch.pages ? { ...currentDraft.pages, ...contentPatch.pages } : currentDraft.pages,
    hero: contentPatch.hero ? { ...currentDraft.hero, ...contentPatch.hero } : currentDraft.hero,
    about: contentPatch.about ? { ...currentDraft.about, ...contentPatch.about } : currentDraft.about,
    socialLinks: contentPatch.socialLinks
      ? { ...currentDraft.socialLinks, ...contentPatch.socialLinks }
      : currentDraft.socialLinks,
    contact: contentPatch.contact ? { ...currentDraft.contact, ...contentPatch.contact } : currentDraft.contact,
    branding: contentPatch.branding ? { ...currentDraft.branding, ...contentPatch.branding } : currentDraft.branding,
    seo: contentPatch.seo ? { ...currentDraft.seo, ...contentPatch.seo } : currentDraft.seo,
  };

  rec.draftConfig = nextDraft;
  if (customDomain !== undefined) {
    const cleanDomain = customDomain ? customDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '') : null;
    if (cleanDomain && state.configs.some((c) => c.gymId !== gymId && c.customDomain === cleanDomain)) {
      throw new Error('DOMAIN_TAKEN');
    }
    rec.customDomain = cleanDomain;
    rec.domainVerified = false;
  }
  rec.updatedAt = new Date().toISOString();
  persist();
  syncConfigToDb(rec);
  return rec;
}

export function publishWebsiteConfig(
  gymId: string,
  gymName?: string,
  gymCode?: string | null
): GymWebsiteConfigRecord {
  const rec = getOrCreateWebsiteConfig(gymId, gymName, gymCode);
  if (!rec.gymCode && gymCode) {
    rec.gymCode = gymCode;
  }
  const draft = rec.draftConfig;
  if (draft) {
    Object.assign(rec, draft);
  }
  rec.isPublished = true;
  rec.publishedAt = new Date().toISOString();
  rec.updatedAt = new Date().toISOString();
  persist();
  syncConfigToDb(rec);
  return rec;
}

export function revertWebsiteDraft(gymId: string, gymName?: string): GymWebsiteConfigRecord {
  const rec = getOrCreateWebsiteConfig(gymId, gymName);
  rec.draftConfig = {
    templateId: rec.templateId,
    theme: rec.theme,
    pages: rec.pages,
    homeSections: rec.homeSections,
    hero: rec.hero,
    about: rec.about,
    testimonials: rec.testimonials,
    galleryItems: rec.galleryItems,
    timings: rec.timings,
    socialLinks: rec.socialLinks,
    contact: rec.contact,
    branding: rec.branding,
    seo: rec.seo,
    hiddenTrainerIds: rec.hiddenTrainerIds,
    trainerOrder: rec.trainerOrder,
    hiddenPlanIds: rec.hiddenPlanIds,
    featuredPlanIds: rec.featuredPlanIds,
    planOrder: rec.planOrder,
    machineCategories: rec.machineCategories ?? ['Strength', 'Cardio', 'Free Weights', 'Cable', 'Functional'],
    machineParts: rec.machineParts ?? ['Full Body', 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'],
  };
  rec.updatedAt = new Date().toISOString();
  persist();
  syncConfigToDb(rec);
  return rec;
}

export function isWebsiteEditLocked(rec: GymWebsiteConfigRecord): boolean {
  return Boolean(rec.isPublished && !rec.editUnlockedAfterPublish);
}

export function setWebsiteEditUnlocked(
  gymId: string,
  unlocked: boolean,
  gymName?: string
): GymWebsiteConfigRecord {
  const rec = getOrCreateWebsiteConfig(gymId, gymName);
  rec.editUnlockedAfterPublish = unlocked;
  rec.updatedAt = new Date().toISOString();
  persist();
  syncConfigToDb(rec);
  return rec;
}

export function markCustomDomainVerified(gymId: string, verified: boolean): GymWebsiteConfigRecord {
  const rec = getOrCreateWebsiteConfig(gymId);
  rec.domainVerified = verified;
  rec.updatedAt = new Date().toISOString();
  persist();
  syncConfigToDb(rec);
  return rec;
}

export function findGymIdByCustomDomain(host: string): string | null {
  const clean = host.trim().toLowerCase().split(':')[0];
  if (!clean) return null;
  const hit = state.configs.find(
    (c) => c.customDomain === clean && c.isPublished && c.domainVerified
  );
  return hit?.gymId ?? null;
}

export function listAllGymWebsites(): Array<{
  gymId: string;
  templateId: string;
  isPublished: boolean;
  editUnlockedAfterPublish: boolean;
  customDomain: string | null;
  publishedAt: string | null;
  updatedAt: string;
}> {
  return state.configs.map((c) => ({
    gymId: c.gymId,
    templateId: c.templateId,
    isPublished: c.isPublished,
    editUnlockedAfterPublish: Boolean(c.editUnlockedAfterPublish),
    customDomain: c.customDomain,
    publishedAt: c.publishedAt,
    updatedAt: c.updatedAt,
  }));
}

export function listMachines(gymId: string, activeOnly = false, gymCode?: string | null): GymMachineRecord[] {
  return state.machines
    .filter(
      (m) =>
        m.gymId === gymId &&
        (!gymCode || !m.gymCode || m.gymCode === gymCode) &&
        (!activeOnly || m.isActive)
    )
    .sort((a, b) => a.order - b.order);
}

export function createMachine(
  gymId: string,
  input: {
    name: string;
    category: string;
    muscleGroup: string;
    description?: string;
    image?: string;
    isActive?: boolean;
  },
  gymCode?: string | null
): GymMachineRecord {
  const recConfig = getOrCreateWebsiteConfig(gymId, undefined, gymCode);
  const now = new Date().toISOString();
  const currentMax = state.machines
    .filter((m) => m.gymId === gymId)
    .reduce((max, m) => Math.max(max, m.order), -1);
  const rec: GymMachineRecord = {
    id: `mach_${crypto.randomBytes(6).toString('hex')}`,
    gymId,
    gymCode: recConfig.gymCode ?? gymCode ?? null,
    name: input.name.trim(),
    category: input.category.trim(),
    muscleGroup: input.muscleGroup.trim(),
    description: (input.description ?? '').trim(),
    image: input.image ?? '',
    order: currentMax + 1,
    isActive: input.isActive ?? true,
    createdAt: now,
    updatedAt: now,
  };
  state.machines.push(rec);
  persist();
  syncMachineToDb(rec);
  return rec;
}

export function updateMachine(
  gymId: string,
  machineId: string,
  patch: Partial<Omit<GymMachineRecord, 'id' | 'gymId' | 'createdAt'>>
): GymMachineRecord | null {
  const idx = state.machines.findIndex((m) => m.id === machineId && m.gymId === gymId);
  if (idx === -1) return null;
  state.machines[idx] = {
    ...state.machines[idx],
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  persist();
  syncMachineToDb(state.machines[idx]);
  return state.machines[idx];
}

export function deleteMachine(gymId: string, machineId: string): boolean {
  const before = state.machines.length;
  state.machines = state.machines.filter((m) => !(m.id === machineId && m.gymId === gymId));
  if (state.machines.length !== before) {
    persist();
    if (isDbMode()) {
      void prisma.gymMachine.deleteMany({ where: { id: machineId, gymId } }).catch(() => {});
    }
    return true;
  }
  return false;
}

export function reorderMachines(gymId: string, orderedIds: string[]): GymMachineRecord[] {
  const orderMap = new Map(orderedIds.map((id, i) => [id, i]));
  for (const m of state.machines) {
    if (m.gymId === gymId && orderMap.has(m.id)) {
      m.order = orderMap.get(m.id)!;
      m.updatedAt = new Date().toISOString();
    }
  }
  persist();
  for (const m of state.machines) {
    if (m.gymId === gymId) syncMachineToDb(m);
  }
  return listMachines(gymId);
}

export function purgeWebsiteDataForGym(gymId: string): void {
  state.configs = state.configs.filter((c) => c.gymId !== gymId);
  state.machines = state.machines.filter((m) => m.gymId !== gymId);
  persist();
}
