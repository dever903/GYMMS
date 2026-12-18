import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { createEnquiry, listTrainers } from '../lib/dashboard-store';
import { getExtendedSettings, logActivity } from '../lib/luxury-store';
import { prisma } from '../lib/prisma';
import { getGymFeatureFlags } from '../lib/superadmin-store';
import {
  findGymIdByCustomDomain,
  getOrCreateWebsiteConfig,
  listMachines,
} from '../lib/website-store';
import { evaluateMaintenanceMode } from '../lib/gym-access-store';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();

const publicReadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const enquiryRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many enquiry requests from this IP. Please try again in an hour.',
    },
  },
});

function sanitizeText(input: string): string {
  return input
    .replace(/<[^>]*>?/gm, '')
    .replace(/[<>]/g, '')
    .trim();
}

const publicEnquirySchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().min(10).max(20),
  email: z.string().email().max(120).optional().or(z.literal('')),
  message: z.string().max(600).optional().default(''),
  interestedPlanId: z.string().max(80).optional().nullable(),
  preferredTime: z.string().max(80).optional().nullable(),
  website: z.string().max(200).optional(), // honeypot
  _hp: z.string().max(200).optional(), // honeypot
  turnstileToken: z.string().max(2048).optional(),
});

// GET /api/public/resolve-host?host=rahulfitness.in
router.get(
  '/resolve-host',
  publicReadLimiter,
  asyncHandler(async (req, res) => {
    const host = String(req.query.host ?? '').trim().toLowerCase();
    if (!host) throw new AppError(400, 'HOST_REQUIRED', 'host query parameter is required');
    const gymId = findGymIdByCustomDomain(host);
    if (!gymId) {
      res.json({ success: true, data: { slug: null } });
      return;
    }
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { slug: true } });
    res.json({ success: true, data: { slug: gym?.slug ?? null } });
  })
);

// GET /api/public/gym/:slug (no auth, cached, explicit DTO whitelist)
router.get(
  '/gym/:slug',
  publicReadLimiter,
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug).trim().toLowerCase();
    const gym = await prisma.gym.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        phone: true,
        email: true,
        address: true,
        city: true,
        status: true,
        gymCode: true,
        logoUrl: true,
      },
    });

    if (!gym || gym.status === 'SUSPENDED') {
      res.status(404).json({
        success: true,
        data: { comingSoon: true, reason: 'NOT_FOUND', gymName: 'Fitness Club', slug },
      });
      return;
    }

    const flags = getGymFeatureFlags(gym.id);
    const config = getOrCreateWebsiteConfig(gym.id, gym.name, gym.gymCode);
    const maintenance = evaluateMaintenanceMode(gym.id);

    if (maintenance.inMaintenance && (maintenance.target === 'WEBSITE' || maintenance.target === 'BOTH')) {
      res.json({
        success: true,
        data: {
          comingSoon: true,
          reason: 'MAINTENANCE',
          gymName: gym.name,
          slug,
          maintenanceUntil: maintenance.until,
          maintenanceMessage: maintenance.message || null,
        },
      });
      return;
    }

    if (
      !flags.modules.websiteBuilder ||
      !config.isPublished ||
      (gym.gymCode && config.gymCode && config.gymCode !== gym.gymCode)
    ) {
      res.json({
        success: true,
        data: {
          comingSoon: true,
          reason: !flags.modules.websiteBuilder ? 'FEATURE_DISABLED' : 'UNPUBLISHED',
          gymName: gym.name,
          slug: gym.slug,
        },
      });
      return;
    }

    const ext = getExtendedSettings(gym.id);
    const allPlans = await prisma.membershipPlan.findMany({
      where: { gymId: gym.id, isActive: true },
      select: {
        id: true,
        name: true,
        planType: true,
        durationDays: true,
        price: true,
        description: true,
      },
    });

    const hiddenPlanSet = new Set(config.hiddenPlanIds || []);
    const featuredPlanSet = new Set(config.featuredPlanIds || []);
    const planOrderMap = new Map((config.planOrder || []).map((id, i) => [id, i]));
    const publicPlans = allPlans
      .filter((p) => !hiddenPlanSet.has(p.id))
      .sort((a, b) => (planOrderMap.get(a.id) ?? 999) - (planOrderMap.get(b.id) ?? 999))
      .map((p) => ({
        id: p.id,
        name: p.name,
        planType: p.planType,
        durationDays: p.durationDays,
        price: Number(p.price),
        description: p.description ?? '',
        featured: featuredPlanSet.has(p.id),
      }));

    // Explicit Trainer DTO whitelist (NO phone, email, salary, or internal notes)
    const hiddenTrainerSet = new Set(config.hiddenTrainerIds || []);
    const trainerOrderMap = new Map((config.trainerOrder || []).map((id, i) => [id, i]));
    const publicTrainers = listTrainers(gym.id)
      .filter((t) => t.status === 'ACTIVE' && !hiddenTrainerSet.has(t.id))
      .sort((a, b) => (trainerOrderMap.get(a.id) ?? 999) - (trainerOrderMap.get(b.id) ?? 999))
      .map((t) => ({
        id: t.id,
        name: t.fullName,
        photo: t.photoUrl ?? null,
        speciality: t.specialization || 'Strength & Conditioning',
        experienceYears: Number(t.experienceYears ?? 3),
      }));

    const publicMachines = listMachines(gym.id, true, gym.gymCode).map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      muscleGroup: m.muscleGroup,
      description: m.description,
      image: m.image,
      order: m.order,
    }));

    const publicGallery = (config.galleryItems || [])
      .filter((g) => g.visible !== false)
      .sort((a, b) => a.order - b.order);

    const publicTestimonials = (config.testimonials || [])
      .filter((t) => t.visible !== false)
      .sort((a, b) => a.order - b.order);

    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({
      success: true,
      data: {
        comingSoon: false,
        gymProfile: {
          name: config.branding.displayName || gym.name,
          slug: gym.slug,
          logo: config.branding.logo || gym.logoUrl || ext.logoUrl || null,
          favicon: config.branding.favicon || null,
          tagline: config.branding.tagline || '',
          address: config.contact.address || gym.address || '',
          city: gym.city || '',
          phone: config.contact.phone || gym.phone || '',
          email: config.contact.email || gym.email || '',
        },
        websiteConfig: {
          templateId: config.templateId,
          theme: config.theme,
          pages: config.pages,
          homeSections: [...config.homeSections].sort((a, b) => a.order - b.order),
          hero: config.hero,
          about: config.about,
          timings: config.timings,
          socialLinks: config.socialLinks,
          contact: config.contact,
          seo: config.seo,
          customDomain: config.customDomain,
          publishedAt: config.publishedAt,
        },
        plans: publicPlans,
        trainers: publicTrainers,
        machines: publicMachines,
        gallery: publicGallery,
        testimonials: publicTestimonials,
      },
    });
  })
);

// POST /api/public/gym/:slug/enquiry
router.post(
  '/gym/:slug/enquiry',
  enquiryRateLimiter,
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug).trim().toLowerCase();
    const gym = await prisma.gym.findUnique({
      where: { slug },
      select: { id: true, name: true, status: true, gymCode: true },
    });
    if (!gym || gym.status === 'SUSPENDED') {
      throw new AppError(404, 'GYM_NOT_FOUND', 'Gym website not found');
    }

    const flags = getGymFeatureFlags(gym.id);
    const config = getOrCreateWebsiteConfig(gym.id, gym.name, gym.gymCode);
    const maintenance = evaluateMaintenanceMode(gym.id);

    if (maintenance.inMaintenance && (maintenance.target === 'WEBSITE' || maintenance.target === 'BOTH')) {
      res.json({
        success: true,
        data: {
          comingSoon: true,
          reason: 'MAINTENANCE',
          gymName: gym.name,
          slug,
          maintenanceUntil: maintenance.until,
          maintenanceMessage: maintenance.message || null,
        },
      });
      return;
    }
    if (
      !flags.modules.websiteBuilder ||
      !config.isPublished ||
      (gym.gymCode && config.gymCode && config.gymCode !== gym.gymCode)
    ) {
      throw new AppError(403, 'WEBSITE_UNAVAILABLE', 'This gym website is not published');
    }

    const body = publicEnquirySchema.parse(req.body);

    // Honeypot anti-spam check (pretend success to confuse bots without storing spam)
    if ((body.website && body.website.trim().length > 0) || (body._hp && body._hp.trim().length > 0)) {
      res.status(201).json({
        success: true,
        data: { accepted: true, message: 'Thank you! Our team will contact you shortly.' },
      });
      return;
    }

    const turnstileSecret = process.env.TURNSTILE_SECRET_KEY;
    if (turnstileSecret) {
      if (!body.turnstileToken) {
        throw new AppError(400, 'CAPTCHA_REQUIRED', 'Please complete the verification challenge.');
      }
      const verifyForm = new URLSearchParams({
        secret: turnstileSecret,
        response: body.turnstileToken,
        ...(req.ip ? { remoteip: req.ip } : {}),
      });
      const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: verifyForm.toString(),
        signal: AbortSignal.timeout(10000),
      });
      const verifyData = (await verifyRes.json().catch(() => ({}))) as { success?: boolean };
      if (!verifyRes.ok || !verifyData.success) {
        throw new AppError(400, 'CAPTCHA_FAILED', 'Verification challenge failed. Please try again.');
      }
    }

    const rawDigits = body.phone.replace(/\D/g, '').replace(/^0+/, '');
    const digits = rawDigits.length === 12 && rawDigits.startsWith('91') ? rawDigits.slice(-10) : rawDigits;
    if (digits.length !== 10) {
      throw new AppError(400, 'INVALID_PHONE', 'Please enter a valid 10-digit mobile number');
    }

    const cleanName = sanitizeText(body.name);
    if (cleanName.length < 2) {
      throw new AppError(400, 'INVALID_NAME', 'Please enter a valid name (at least 2 characters)');
    }
    const cleanMessage = sanitizeText(body.message || '');
    const cleanTime = body.preferredTime ? sanitizeText(body.preferredTime) : '';
    const notesParts = [cleanMessage, cleanTime ? `Preferred time: ${cleanTime}` : ''].filter(Boolean);

    const record = createEnquiry(gym.id, {
      fullName: cleanName,
      phone: digits,
      email: body.email?.trim() || undefined,
      interestedPlan: body.interestedPlanId || undefined,
      source: 'WEBSITE',
      status: 'NEW',
      notes: notesParts.join(' · ') || 'Submitted from public gym website',
    });

    logActivity({
      gymId: gym.id,
      actorId: 'public_website',
      actorName: cleanName,
      actorRole: 'WEBSITE_VISITOR',
      action: 'WEBSITE_ENQUIRY_CREATED',
      module: 'enquiries',
      entityType: 'Enquiry',
      entityId: record.id,
      entityName: `${cleanName} · ${digits}`,
      before: null,
      after: { source: 'WEBSITE', interestedPlanId: body.interestedPlanId ?? null },
      reason: null,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: false,
    });

    res.status(201).json({
      success: true,
      data: {
        accepted: true,
        enquiryId: record.id,
        message: 'Thank you! Your enquiry has been sent to the gym team.',
      },
    });
  })
);

export default router;
