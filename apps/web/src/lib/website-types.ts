export type WebsitePageKey = 'home' | 'machines' | 'gallery' | 'about' | 'contact';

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

export interface WebsiteHomeSection {
  id: string;
  type: 'hero' | 'highlights' | 'machines' | 'plans' | 'trainers' | 'testimonials' | 'cta' | 'enquiry';
  label: string;
  visible: boolean;
  order: number;
  content?: Record<string, unknown>;
}

export interface PublicGymProfile {
  name: string;
  slug: string;
  logo: string | null;
  favicon: string | null;
  tagline: string;
  address: string;
  city: string;
  phone: string;
  email: string;
}

export interface PublicPlanItem {
  id: string;
  name: string;
  planType: string;
  durationDays: number;
  price: number;
  description: string;
  featured: boolean;
}

export interface PublicTrainerItem {
  id: string;
  name: string;
  photo: string | null;
  speciality: string;
  experienceYears: number;
}

export interface PublicMachineItem {
  id: string;
  name: string;
  category: string;
  muscleGroup: string;
  description: string;
  image: string;
  order: number;
}

export interface PublicGalleryItem {
  id: string;
  url: string;
  caption: string;
  alt?: string;
  category: string;
  order: number;
  visible: boolean;
}

export interface PublicTestimonialItem {
  id: string;
  name: string;
  role?: string;
  text: string;
  rating: number;
  photo: string;
  photoAlt?: string;
  beforeImage?: string;
  afterImage?: string;
  visible: boolean;
  order: number;
}

export interface AboutOwnerProfile {
  name: string;
  title: string;
  experienceYears: number;
  bio: string;
  quote: string;
  photo: string;
  photoAlt?: string;
  achievements: string[];
  instagram?: string;
  youtube?: string;
  whatsapp?: string;
}

export interface AboutTrainerProfile {
  id: string;
  name: string;
  role: string;
  experienceYears: number;
  specialities: string[];
  certifications: string[];
  bio: string;
  photo: string;
  photoAlt?: string;
  instagram?: string;
  whatsapp?: string;
  order: number;
}

export interface AboutFeatureItem {
  id: string;
  title: string;
  description: string;
  iconKey?: string;
}

export interface PublicTimingItem {
  day: string;
  open: string;
  close: string;
  closed: boolean;
}

export type HeroElementKey = 'headline' | 'subtitle' | 'cta' | 'phone' | 'outlineWord' | 'heroImage' | 'headerCta';

export type HeroStickerKind =
  | 'star'
  | 'flame'
  | 'dumbbell'
  | 'zap'
  | 'award'
  | 'trophy'
  | 'heart'
  | 'shield'
  | 'crown'
  | 'arrow-down'
  | 'circle'
  | 'ring'
  | 'badge'
  | 'slash'
  | 'rect'
  | 'rounded-rect'
  | 'check'
  | 'check-badge'
  | 'text-box';

export interface HeroStickerItem {
  id: string;
  kind: HeroStickerKind;
  page?: WebsitePageKey;
  label?: string;
  x: number;
  y: number;
  scale: number;
  rotate: number;
  color: string;
  opacity?: number;
}

export type HeroElementAnimation = 'none' | 'fade-up' | 'slide-left' | 'zoom-in' | 'glow-pulse';
export type HeroButtonShape = 'default' | 'rect' | 'pill' | 'skew' | 'outline';

export interface HeroElementTransform {
  x?: number;     // horizontal offset cqw (-45 to +45)
  y?: number;     // vertical offset cqw (-45 to +45)
  scale?: number; // 0.5 to 2.2 (default 1)
  widthPct?: number; // 12 to 90 cqw (box width without scaling font)
  width?: number; // px width for exact box resizable elements (e.g. headerCta)
  height?: number; // px height for exact box resizable elements
  offsetX?: number; // px translate compensation so opposite edge stays pinned
  offsetY?: number; // px translate compensation so opposite edge stays pinned
  rotate?: number; // 0 to 360 degrees (default 0)
  color?: string;
  fontPair?: string;
  shape?: HeroButtonShape;
  animation?: HeroElementAnimation;
}

export type HeroLayoutOverrides = Partial<Record<HeroElementKey, HeroElementTransform>>;

export interface SiteData {
  gymProfile: PublicGymProfile;
  websiteConfig: {
    templateId: string;
    theme: WebsiteTheme;
    pages: Record<WebsitePageKey, boolean>;
    homeSections: WebsiteHomeSection[];
    hero: {
      title: string;
      subtitle: string;
      image: string;
      ctaText: string;
      ctaLink: string;
      layout?: HeroLayoutOverrides;
      stickers?: HeroStickerItem[];
    };
    about: {
      text: string;
      paragraphs?: string[];
      establishedYear?: string;
      establishedBadge?: string;
      storyEyebrow?: string;
      storyHeading?: string;
      missionLabel?: string;
      mission?: string;
      image: string;
      imageAlt?: string;
      stats: Array<{ id: string; label: string; value: string }>;
      values: Array<{ id: string; title: string; text: string }>;
      whyChooseUs?: AboutFeatureItem[];
      owner?: AboutOwnerProfile;
      teamProfiles?: AboutTrainerProfile[];
    };
    timings: PublicTimingItem[];
    socialLinks: {
      instagram: string;
      facebook: string;
      youtube: string;
      whatsapp: string;
      x: string;
      mapsUrl: string;
    };
    contact: {
      phone: string;
      email: string;
      address: string;
      mapEmbedUrl: string;
    };
    seo: {
      title: string;
      description: string;
      ogImage: string;
    };
    customDomain: string | null;
    publishedAt: string | null;
    machineCategories?: string[];
    machineParts?: string[];
    customTexts?: Record<string, string>;
    hiddenBlocks?: string[];
    customStyles?: Record<string, { scale?: number; color?: string }>;
  };
  plans: PublicPlanItem[];
  trainers: PublicTrainerItem[];
  machines: PublicMachineItem[];
  gallery: PublicGalleryItem[];
  testimonials: PublicTestimonialItem[];
}

export interface PublicSiteResponse {
  comingSoon: boolean;
  reason?: string;
  gymName?: string;
  slug?: string;
  gymProfile?: SiteData['gymProfile'];
  websiteConfig?: SiteData['websiteConfig'];
  plans?: PublicPlanItem[];
  trainers?: PublicTrainerItem[];
  machines?: PublicMachineItem[];
  gallery?: PublicGalleryItem[];
  testimonials?: PublicTestimonialItem[];
}

export interface TemplateProps {
  data: SiteData;
  page: WebsitePageKey;
  basePath: string;
  isPreview?: boolean;
  selectedElement?: HeroElementKey | null;
  onSelectElement?: (el: HeroElementKey) => void;
  onUpdateElementTransform?: (el: HeroElementKey, patch: HeroElementTransform) => void;
  selectedStickerId?: string | null;
  onSelectSticker?: (id: string | null) => void;
  onUpdateSticker?: (id: string, patch: Partial<HeroStickerItem>) => void;
  onDeleteSticker?: (id: string) => void;
  onDoubleClickArea?: (area: string) => void;
  onNavigatePage?: (page: WebsitePageKey) => void;
}

export const FONT_PAIR_MAP: Record<string, { label: string; heading: string; body: string }> = {
  'bebas-inter': {
    label: 'Bebas Neue + Inter (Athletic)',
    heading: '"Bebas Neue", "Oswald", system-ui, sans-serif',
    body: '"Inter", system-ui, sans-serif',
  },
  'cormorant-dm': {
    label: 'Cormorant + DM Sans (Editorial)',
    heading: '"Cormorant Garamond", Georgia, serif',
    body: '"DM Sans", system-ui, sans-serif',
  },
  'playfair-manrope': {
    label: 'Playfair + Manrope (Luxury)',
    heading: '"Playfair Display", Georgia, serif',
    body: '"Manrope", system-ui, sans-serif',
  },
  'space-jetbrains': {
    label: 'Space Grotesk + JetBrains Mono (Industrial)',
    heading: '"Space Grotesk", system-ui, sans-serif',
    body: '"JetBrains Mono", monospace',
  },
  'oswald-inter': {
    label: 'Oswald + Inter (Bold)',
    heading: '"Oswald", system-ui, sans-serif',
    body: '"Inter", system-ui, sans-serif',
  },
  'manrope-inter': {
    label: 'Manrope + Inter (Modern Studio)',
    heading: '"Manrope", system-ui, sans-serif',
    body: '"Inter", system-ui, sans-serif',
  },
  'alfa-slab': {
    label: 'Alfa Slab One + Roboto Slab (Brutalist)',
    heading: '"Alfa Slab One", Georgia, serif',
    body: '"Roboto Slab", Georgia, serif',
  },
  'montserrat-inter': {
    label: 'Montserrat Black + Inter (Geometric)',
    heading: '"Montserrat", system-ui, sans-serif',
    body: '"Inter", system-ui, sans-serif',
  },
  'anton-inter': {
    label: 'Anton + Inter (Ultra-Heavy Condensed)',
    heading: '"Anton", system-ui, sans-serif',
    body: '"Inter", system-ui, sans-serif',
  },
  'syne-inter': {
    label: 'Syne ExtraBold + Inter (Wide Brutalist)',
    heading: '"Syne", system-ui, sans-serif',
    body: '"Inter", system-ui, sans-serif',
  },
  'blackops-inter': {
    label: 'Black Ops One + Inter (Sport Stencil)',
    heading: '"Black Ops One", system-ui, sans-serif',
    body: '"Inter", system-ui, sans-serif',
  },
};

export const RADIUS_MAP: Record<WebsiteTheme['radius'], string> = {
  sharp: '2px',
  soft: '12px',
  round: '24px',
};
