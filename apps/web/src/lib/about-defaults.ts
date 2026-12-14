import type {
  AboutFeatureItem,
  AboutOwnerProfile,
  AboutTrainerProfile,
  PublicGalleryItem,
  PublicTestimonialItem,
} from '@/lib/website-types';

// Placeholder SVG silhouette for owner / trainer / members with no uploaded photo yet
export const SILHOUETTE_DATA_URL =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 500'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%2316141d'/%3E%3Cstop offset='100%25' stop-color='%230b0b0d'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='400' height='500' fill='url(%23g)'/%3E%3Ccircle cx='200' cy='170' r='68' fill='%23272434' stroke='%23a64dff' stroke-opacity='0.45' stroke-width='2'/%3E%3Cpath d='M80 440c8-78 58-120 120-120s112 42 120 120H80z' fill='%23272434' stroke='%23a64dff' stroke-opacity='0.35' stroke-width='2'/%3E%3C/svg%3E";

// TODO: Edit default story, established year, and mission here or inside /admin/about
export const ABOUT_STORY_DEFAULTS = {
  establishedYear: '2016',
  mission: 'To build lifelong strength, disciplined habits, and measurable athletic progress for every member.',
  paragraphs: (gymName: string) => [
    `${gymName} was built around a clear standard: commercial-grade strength equipment, structured progressive programming, and coaches who pay attention to every single rep.`,
    `Whether your goal is fat loss, strength milestones, hypertrophy, or athletic conditioning, our floor combines heavy iron, dedicated turf lanes, and calm coaching discipline without gimmicks.`,
  ],
  imageAlt: 'Main training floor with strength racks and conditioning turf',
};

// TODO: Update founder details here or upload portrait inside /admin/about
export const DEFAULT_OWNER_PROFILE: AboutOwnerProfile = {
  name: 'Vikram Singh Rathore',
  title: 'Founder & Head Coach',
  experienceYears: 12,
  bio: 'Started coaching competitive lifters and everyday members after a decade in national-level strength sports. Leads floor standards, trainer mentorship, and customized progression systems so beginners and advanced athletes train with purpose.',
  quote: 'Intensity matters, but consistency and clean mechanics build bodies that last a lifetime.',
  photo: '',
  photoAlt: 'Founder and Head Coach portrait',
  achievements: [
    'NSCA Certified Strength Specialist',
    '12+ Years Coaching Experience',
    '2,400+ Guided Transformations',
    'Former State Powerlifting Medalist',
  ],
  instagram: 'https://instagram.com',
  youtube: 'https://youtube.com',
  whatsapp: '',
};

// TODO: Edit default stats here or inside /admin/about (numeric values count up on scroll)
export const DEFAULT_ABOUT_STATS = [
  { id: 'st_exp', label: 'Years Experience', value: '10+' },
  { id: 'st_mem', label: 'Happy Members', value: '2,500+' },
  { id: 'st_mch', label: 'Pro Machines', value: '48+' },
  { id: 'st_trn', label: 'Certified Trainers', value: '8+' },
];

// Seeded 4 sample trainers so layout is complete out of the box (editable in /admin/about)
export const DEFAULT_SAMPLE_TRAINERS: AboutTrainerProfile[] = [
  {
    id: 'trn_seed_1',
    name: 'Arjun Mehta',
    role: 'Head Strength Coach',
    experienceYears: 8,
    specialities: ['Powerlifting', 'Barbell Mechanics', 'Hypertrophy'],
    certifications: ['CSCS', 'K11 Master Trainer'],
    bio: 'Specializes in squat, bench, and deadlift mechanics alongside periodized strength blocks for intermediate and advanced lifters.',
    photo: '',
    photoAlt: 'Arjun Mehta — Head Strength Coach',
    instagram: 'https://instagram.com',
    whatsapp: '',
    order: 0,
  },
  {
    id: 'trn_seed_2',
    name: 'Neha Kapoor',
    role: 'Cardio & Fat-Loss Specialist',
    experienceYears: 6,
    specialities: ['Metabolic Conditioning', 'HIIT', 'Body Recomposition'],
    certifications: ['ACE Certified PT', 'Precision Nutrition L1'],
    bio: 'Designs sustainable conditioning blocks paired with practical habit coaching for steady fat loss and cardiovascular stamina.',
    photo: '',
    photoAlt: 'Neha Kapoor — Cardio Coach',
    instagram: 'https://instagram.com',
    whatsapp: '',
    order: 1,
  },
  {
    id: 'trn_seed_3',
    name: 'Kabir Verma',
    role: 'Mobility & Functional Coach',
    experienceYears: 7,
    specialities: ['Kettlebell Flow', 'Athletic Mobility', 'Injury Prevention'],
    certifications: ['FMS Level 2', 'CrossFit L2'],
    bio: 'Focuses on joint longevity, core stability, and explosive athletic movement for busy professionals and athletes.',
    photo: '',
    photoAlt: 'Kabir Verma — Mobility & Functional Coach',
    instagram: 'https://instagram.com',
    whatsapp: '',
    order: 2,
  },
  {
    id: 'trn_seed_4',
    name: 'Riya Sharma',
    role: 'Yoga & Recovery Coach',
    experienceYears: 5,
    specialities: ['Power Yoga', 'Posture Alignment', 'Active Recovery'],
    certifications: ['RYT 500 Yoga Alliance', 'Rehab Specialist'],
    bio: 'Blends strength-focused vinyasa, breathwork, and thoracic mobility to improve recovery between heavy lifting sessions.',
    photo: '',
    photoAlt: 'Riya Sharma — Yoga & Recovery Coach',
    instagram: 'https://instagram.com',
    whatsapp: '',
    order: 3,
  },
];

// TODO: Replace with your real gym advantages inside /admin/about
export const DEFAULT_WHY_CHOOSE_US: AboutFeatureItem[] = [
  {
    id: 'wcu_1',
    iconKey: 'dumbbell',
    title: 'Modern Machines',
    description: 'Bio-mechanically calibrated plate-loaded and selectorized stations kept in tournament condition.',
  },
  {
    id: 'wcu_2',
    iconKey: 'award',
    title: 'Certified Trainers',
    description: 'Every floor coach holds accredited credentials and conducts proper movement screening.',
  },
  {
    id: 'wcu_3',
    iconKey: 'shield',
    title: 'Clean Environment',
    description: 'Sanitized equipment bays, fresh ventilation, and spotless locker and shower suites.',
  },
  {
    id: 'wcu_4',
    iconKey: 'clock',
    title: 'Flexible Timings',
    description: 'Early morning 5:30 AM to 10:00 PM schedule built for early risers and late lifters alike.',
  },
  {
    id: 'wcu_5',
    iconKey: 'target',
    title: 'Personal Training',
    description: '1-on-1 customized programming with tracked progressive overload and form review.',
  },
  {
    id: 'wcu_6',
    iconKey: 'utensils',
    title: 'Diet Guidance',
    description: 'Practical protein-forward nutrition templates tailored around Indian home meals.',
  },
];

// TODO: Customize 3 core pillars here or in /admin/about
export const DEFAULT_VALUE_PILLARS = [
  {
    id: 'val_strength',
    title: 'Strength',
    text: 'Progressive barbell and machine loading tracked every week so you get measurably stronger.',
  },
  {
    id: 'val_conditioning',
    title: 'Conditioning',
    text: 'Structured turf, sled, and ergometer intervals engineered for real endurance without burnout.',
  },
  {
    id: 'val_coaching',
    title: 'Coaching',
    text: 'Hands-on technical cues, accountability check-ins, and zero guesswork from day one.',
  },
];

export const DEFAULT_TESTIMONIALS: PublicTestimonialItem[] = [
  {
    id: 'test_1',
    name: 'Rohit Deshmukh',
    role: '16-Week Recomposition · -11 kg',
    text: 'Dropped 11 kg while adding 30 kg to my deadlift. The coaches check posture every week and keep training simple.',
    rating: 5,
    photo: '',
    photoAlt: 'Rohit Deshmukh transformation story',
    visible: true,
    order: 0,
  },
  {
    id: 'test_2',
    name: 'Ananya Joshi',
    role: 'Strength & Mobility · 9 Months',
    text: 'Cleanest floor in town and zero intimidation for beginners. I went from never touching a barbell to unassisted pull-ups.',
    rating: 5,
    photo: '',
    photoAlt: 'Ananya Joshi member testimonial',
    visible: true,
    order: 1,
  },
  {
    id: 'test_3',
    name: 'Siddharth Nair',
    role: 'Personal Training · 6 Months',
    text: 'Consistent programming, top machines, and practical diet adjustments made it easy to stay on track with a 9-to-7 job.',
    rating: 5,
    photo: '',
    photoAlt: 'Siddharth Nair member testimonial',
    visible: true,
    order: 2,
  },
];

export const DEFAULT_GALLERY_FALLBACKS = (heroCanvasUrl: string): PublicGalleryItem[] => [
  { id: 'gal_fb_1', url: heroCanvasUrl, caption: 'Main Strength & Free-Weight Zone', alt: 'Strength zone', category: 'Floor', order: 0, visible: true },
  { id: 'gal_fb_2', url: '/hero-canvases/violet-kettlebell.png', caption: 'Functional & Kettlebell Turf', alt: 'Functional training area', category: 'Conditioning', order: 1, visible: true },
  { id: 'gal_fb_3', url: '/hero-canvases/violet-box-squat.png', caption: 'Olympic Squat Racks & Calibrated Plates', alt: 'Squat rack area', category: 'Strength', order: 2, visible: true },
  { id: 'gal_fb_4', url: '/hero-canvases/violet-barbell-squat.png', caption: 'Guided Personal Coaching Bay', alt: 'Personal training bay', category: 'Coaching', order: 3, visible: true },
  { id: 'gal_fb_5', url: '/hero-canvases/magenta-amber-split.png', caption: 'Athletic Conditioning Studio', alt: 'Conditioning studio', category: 'Cardio', order: 4, visible: true },
  { id: 'gal_fb_6', url: '/hero-canvases/cyan-emerald-ring.png', caption: 'Recovery & Cool-Down Stretch Zone', alt: 'Recovery area', category: 'Floor', order: 5, visible: true },
];
