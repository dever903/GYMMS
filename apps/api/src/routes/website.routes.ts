import dns from 'node:dns/promises';
import { Router } from 'express';
import { z } from 'zod';
import { logActivity } from '../lib/luxury-store';
import { prisma } from '../lib/prisma';
import { getGymFeatureFlags, getOrCreateGymCodeEntry, recordImageEvent } from '../lib/superadmin-store';
import {
  archiveWebsiteSnapshot,
  countArchivedWebsitesForCode,
  MAX_SITES_PER_GYM_CODE,
} from '../lib/gym-access-store';
import { uploadBase64ToCloudinary } from '../utils/cloudinary';
import {
  createMachine,
  deleteMachine,
  getOrCreateWebsiteConfig,
  isWebsiteEditLocked,
  listMachines,
  markCustomDomainVerified,
  publishWebsiteConfig,
  reorderMachines,
  revertWebsiteDraft,
  saveWebsiteDraft,
  setWebsiteEditUnlocked,
  updateMachine,
} from '../lib/website-store';
import { requireAuth, requireModulePermission, requireTenant } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();

router.use(requireAuth, requireTenant);

function ensureWebsiteEnabled(gymId: string) {
  const flags = getGymFeatureFlags(gymId);
  if (flags.modules.websiteBuilder === false) {
    throw new AppError(403, 'FEATURE_DISABLED', 'Website Builder is disabled for this gym by Super Admin');
  }
}

function ensureWebsiteEditable(gymId: string) {
  ensureWebsiteEnabled(gymId);
}

function ensureTemplateEditable(gymId: string, nextTemplateId?: string) {
  const cfg = getOrCreateWebsiteConfig(gymId);
  if (
    nextTemplateId &&
    nextTemplateId !== cfg.templateId &&
    isWebsiteEditLocked(cfg)
  ) {
    throw new AppError(
      403,
      'TEMPLATE_LOCKED',
      'Template cannot be changed after publish unless Super Admin unlocks template switching.'
    );
  }
}

const machineSchema = z.object({
  name: z.string().min(2).max(120),
  category: z.string().min(1).max(60),
  muscleGroup: z.string().min(1).max(60),
  description: z.string().max(400).optional().default(''),
  image: z.string().max(5_000_000).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

const PRESET_MACHINES: Array<{ name: string; category: string; muscleGroup: string; description: string }> = [
  { name: 'Commercial Treadmill', category: 'Cardio', muscleGroup: 'Cardio / Full Body', description: 'Incline-capable motorized running deck with heart-rate telemetry.' },
  { name: '45° Leg Press', category: 'Strength', muscleGroup: 'Legs', description: 'Plate-loaded heavy sled for quads, glutes, and calves.' },
  { name: 'Power Squat Rack', category: 'Free Weights', muscleGroup: 'Full Body', description: 'Competition-grade rack with safety spotter arms and pull-up bar.' },
  { name: 'Lat Pulldown & Low Row', category: 'Cable', muscleGroup: 'Back', description: 'Dual-pulley cable station for vertical and horizontal back pulls.' },
  { name: 'Functional Cable Crossover', category: 'Cable', muscleGroup: 'Chest / Shoulders', description: 'Adjustable dual-stack cable columns for flyes, presses, and core work.' },
  { name: 'Smith Machine', category: 'Strength', muscleGroup: 'Full Body', description: 'Counterbalanced guided barbell track for controlled compound lifts.' },
];

// GET /api/website/config
router.get(
  '/config',
  requireModulePermission('settings', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId!;
    ensureWebsiteEditable(gymId);
    const flags = getGymFeatureFlags(gymId);
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { name: true, slug: true, gymCode: true } });
    const config = getOrCreateWebsiteConfig(gymId, gym?.name, gym?.gymCode);
    const machines = listMachines(gymId, false, gym?.gymCode ?? config.gymCode);
    res.json({
      success: true,
      data: {
        gymSlug: gym?.slug ?? '',
        gymName: gym?.name ?? '',
        gymCode: gym?.gymCode ?? config.gymCode ?? null,
        websiteFeatures: {
          wbTemplates: flags.modules.wbTemplates !== false,
          wbThemeColors: flags.modules.wbThemeColors !== false,
          wbHeroEditor: flags.modules.wbHeroEditor !== false,
          wbStickersShapes: flags.modules.wbStickersShapes !== false,
          wbAboutEditor: flags.modules.wbAboutEditor !== false,
          wbMachinesEditor: flags.modules.wbMachinesEditor !== false,
          wbGalleryEditor: flags.modules.wbGalleryEditor !== false,
          wbContactTimings: flags.modules.wbContactTimings !== false,
          wbSeoDomain: flags.modules.wbSeoDomain !== false,
          wbPublish: flags.modules.wbPublish !== false,
        },
        config,
        machines,
      },
    });
  })
);

const safeLinkUrlSchema = z
  .string()
  .max(1000)
  .refine(
    (v) => v === '' || v.startsWith('#') || /^https?:\/\//i.test(v),
    'URL must start with http://, https://, or #'
  );

const safeImageInputSchema = z
  .string()
  .max(10_000_000)
  .refine(
    (v) => v === '' || /^https?:\/\//i.test(v) || v.startsWith('data:image/'),
    'Image must be an http(s) URL or data:image URI'
  );

const websiteDraftSchema = z
  .object({
    templateId: z.string().min(1).max(60).optional(),
    customDomain: z.string().max(120).nullable().optional(),
    theme: z
      .object({
        mode: z.enum(['dark', 'light']).optional(),
        primaryColor: z.string().max(40).optional(),
        accentColor: z.string().max(40).optional(),
        bgColor: z.string().max(40).optional(),
        textColor: z.string().max(40).optional(),
        mutedColor: z.string().max(40).optional(),
        fontPair: z.string().max(60).optional(),
        radius: z.enum(['sharp', 'soft', 'round']).optional(),
        buttonStyle: z.enum(['solid', 'outline', 'pill']).optional(),
      })
      .optional(),
    pages: z
      .object({
        home: z.boolean().optional(),
        machines: z.boolean().optional(),
        gallery: z.boolean().optional(),
        about: z.boolean().optional(),
        contact: z.boolean().optional(),
      })
      .optional(),
    homeSections: z
      .array(
        z.object({
          id: z.string().max(80),
          type: z.enum(['hero', 'highlights', 'machines', 'plans', 'trainers', 'testimonials', 'cta', 'enquiry']),
          label: z.string().max(120),
          visible: z.boolean(),
          order: z.number().int().min(0).max(100),
          content: z.record(z.string(), z.unknown()).optional(),
        })
      )
      .max(30)
      .optional(),
    hero: z
      .object({
        title: z.string().max(200).optional(),
        subtitle: z.string().max(500).optional(),
        image: safeImageInputSchema.optional(),
        ctaText: z.string().max(80).optional(),
        ctaLink: safeLinkUrlSchema.optional(),
      })
      .optional(),
    about: z
      .object({
        text: z.string().max(5000).optional(),
        image: safeImageInputSchema.optional(),
        stats: z.array(z.object({ id: z.string().max(60), label: z.string().max(80), value: z.string().max(80) })).max(20).optional(),
        values: z.array(z.object({ id: z.string().max(60), title: z.string().max(100), text: z.string().max(500) })).max(20).optional(),
      })
      .optional(),
    testimonials: z
      .array(
        z.object({
          id: z.string().max(80),
          name: z.string().max(120),
          text: z.string().max(1000),
          rating: z.number().min(1).max(5),
          photo: safeImageInputSchema,
          visible: z.boolean(),
          order: z.number().int().min(0).max(500),
        })
      )
      .max(30)
      .optional(),
    galleryItems: z
      .array(
        z.object({
          id: z.string().max(80),
          url: safeImageInputSchema,
          caption: z.string().max(240),
          category: z.string().max(80),
          order: z.number().int().min(0).max(500),
          visible: z.boolean(),
        })
      )
      .max(30)
      .optional(),
    timings: z
      .array(
        z.object({
          day: z.string().max(30),
          open: z.string().max(20),
          close: z.string().max(20),
          closed: z.boolean(),
        })
      )
      .max(14)
      .optional(),
    socialLinks: z
      .object({
        instagram: safeLinkUrlSchema.optional(),
        facebook: safeLinkUrlSchema.optional(),
        youtube: safeLinkUrlSchema.optional(),
        whatsapp: safeLinkUrlSchema.optional(),
        x: safeLinkUrlSchema.optional(),
        mapsUrl: safeLinkUrlSchema.optional(),
      })
      .optional(),
    contact: z
      .object({
        phone: z.string().max(40).optional(),
        email: z.string().max(160).optional(),
        address: z.string().max(400).optional(),
        mapEmbedUrl: safeLinkUrlSchema.optional(),
      })
      .optional(),
    branding: z
      .object({
        displayName: z.string().max(140).optional(),
        logo: safeImageInputSchema.optional(),
        favicon: safeImageInputSchema.optional(),
        tagline: z.string().max(240).optional(),
      })
      .optional(),
    seo: z
      .object({
        title: z.string().max(160).optional(),
        description: z.string().max(400).optional(),
        ogImage: safeImageInputSchema.optional(),
      })
      .optional(),
    gymProfile: z
      .object({
        logoUrl: safeImageInputSchema.optional(),
      })
      .optional(),
    hiddenTrainerIds: z.array(z.string().max(80)).max(200).optional(),
    trainerOrder: z.array(z.string().max(80)).max(200).optional(),
    hiddenPlanIds: z.array(z.string().max(80)).max(200).optional(),
    featuredPlanIds: z.array(z.string().max(80)).max(200).optional(),
    planOrder: z.array(z.string().max(80)).max(200).optional(),
    machineCategories: z.array(z.string().max(80)).max(50).optional(),
    machineParts: z.array(z.string().max(80)).max(50).optional(),
  });

// PUT /api/website/draft
router.put(
  '/draft',
  requireModulePermission('settings', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId!;
    ensureWebsiteEditable(gymId);
    const parsed = websiteDraftSchema.parse(req.body ?? {});
    ensureTemplateEditable(gymId, parsed.templateId);
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { name: true, gymCode: true } });
    const folderBase = `gyms/${gym?.gymCode || gymId}`;
    const { gymProfile, ...rest } = parsed;
    const payload: Record<string, any> = { ...rest };

    if (payload.hero?.image) {
      payload.hero = { ...payload.hero, image: await uploadBase64ToCloudinary(payload.hero.image, `${folderBase}/hero`) };
    }
    if (payload.about?.image) {
      payload.about = { ...payload.about, image: await uploadBase64ToCloudinary(payload.about.image, `${folderBase}/about`) };
    }
    if (payload.branding) {
      const nextBranding = { ...payload.branding };
      if (nextBranding.logo) {
        nextBranding.logo = await uploadBase64ToCloudinary(nextBranding.logo, `${folderBase}/branding`);
      }
      if (nextBranding.favicon) {
        nextBranding.favicon = await uploadBase64ToCloudinary(nextBranding.favicon, `${folderBase}/branding`);
      }
      payload.branding = nextBranding;
    }
    if (payload.seo?.ogImage) {
      payload.seo = { ...payload.seo, ogImage: await uploadBase64ToCloudinary(payload.seo.ogImage, `${folderBase}/seo`) };
    }
    if (gymProfile?.logoUrl) {
      const uploadedLogo = await uploadBase64ToCloudinary(gymProfile.logoUrl, `${folderBase}/branding`);
      payload.branding = { ...(payload.branding ?? {}), logo: payload.branding?.logo || uploadedLogo };
    }
    if (Array.isArray(payload.testimonials)) {
      payload.testimonials = await Promise.all(
        payload.testimonials.map(async (t: { photo?: string }) => ({
          ...t,
          photo: t.photo ? await uploadBase64ToCloudinary(t.photo, `${folderBase}/testimonials`) : t.photo,
        }))
      );
    }
    if (Array.isArray(payload.galleryItems)) {
      payload.galleryItems = await Promise.all(
        payload.galleryItems.map(async (g: { url?: string; caption?: string }) => ({
          ...g,
          url: g.url ? await uploadBase64ToCloudinary(g.url, `${folderBase}/gallery`) : g.url,
        }))
      );
    }
    try {
      const prevConfig = getOrCreateWebsiteConfig(gymId, gym?.name, gym?.gymCode);
      const prevGalleryUrls = new Set(((prevConfig.draftConfig as { galleryItems?: Array<{ url?: string }> })?.galleryItems || []).map((x) => x.url).filter(Boolean));
      const updated = saveWebsiteDraft(gymId, payload, gym?.name, gym?.gymCode);
      const nextGallery = ((updated.draftConfig as { galleryItems?: Array<{ url?: string; caption?: string }> })?.galleryItems || []);
      for (const item of nextGallery) {
        if (item.url && !prevGalleryUrls.has(item.url)) {
          recordImageEvent({
            gymId,
            gymName: gym?.name || 'Gym',
            gymCode: gym?.gymCode ?? null,
            action: 'added',
            target: 'gallery',
            label: item.caption || 'Gallery photo',
            imageUrl: item.url,
          });
        }
      }
      const nextUrls = new Set(nextGallery.map((x) => x.url).filter(Boolean));
      for (const oldUrl of prevGalleryUrls) {
        if (oldUrl && !nextUrls.has(oldUrl)) {
          recordImageEvent({
            gymId,
            gymName: gym?.name || 'Gym',
            gymCode: gym?.gymCode ?? null,
            action: 'deleted',
            target: 'gallery',
            label: 'Gallery photo removed',
            imageUrl: oldUrl,
          });
        }
      }
      res.json({ success: true, data: { config: updated } });
    } catch (err) {
      if (err instanceof Error && err.message === 'DOMAIN_TAKEN') {
        throw new AppError(409, 'DOMAIN_TAKEN', 'This custom domain is already connected to another gym');
      }
      if (err instanceof Error && err.message === 'GYM_CODE_MISMATCH') {
        throw new AppError(403, 'GYM_CODE_MISMATCH', 'Website data is isolated to this gym 6-digit code.');
      }
      throw err;
    }
  })
);

// POST /api/website/publish (requires valid lifetime 6-digit gymCode)
router.post(
  '/publish',
  requireModulePermission('settings', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId!;
    ensureWebsiteEditable(gymId);
    const currentCfg = getOrCreateWebsiteConfig(gymId);
    const isRepublishSameTemplate =
      currentCfg.isPublished &&
      (!currentCfg.draftConfig?.templateId || currentCfg.draftConfig.templateId === currentCfg.templateId);

    const parsedBody = z
      .object({
        gymCode: z
          .string()
          .trim()
          .regex(/^\d{6}$/, 'Enter your 6-digit Gym Code before publishing')
          .optional(),
      })
      .parse(req.body ?? {});

    const gym = await prisma.gym.findUnique({
      where: { id: gymId },
      select: { name: true, slug: true, gymCode: true },
    });
    if (!gym) throw new AppError(404, 'GYM_NOT_FOUND', 'Gym not found');

    let effectiveGymCode = gym.gymCode;
    if (!isRepublishSameTemplate) {
      const submittedCode = parsedBody.gymCode;
      if (!submittedCode) {
        throw new AppError(400, 'GYM_CODE_REQUIRED', 'Enter your 6-digit Gym Code before publishing');
      }
      if (effectiveGymCode) {
        if (effectiveGymCode !== submittedCode) {
          throw new AppError(
            403,
            'INVALID_GYM_CODE',
            'The 6-digit Gym Code does not match this gym. Assigned codes can never be changed.'
          );
        }
      } else {
        const conflict = await prisma.gym.findFirst({
          where: { gymCode: submittedCode, NOT: { id: gymId } },
          select: { id: true },
        });
        if (conflict) {
          throw new AppError(409, 'GYM_CODE_TAKEN', 'This 6-digit Gym Code is already assigned to another gym');
        }
        await prisma.gym.update({ where: { id: gymId }, data: { gymCode: submittedCode } });
        getOrCreateGymCodeEntry(gymId, submittedCode);
        effectiveGymCode = submittedCode;
      }

      // If switching template on an already-published site, enforce max 3 sites per 6-digit code & archive old site to Super Admin Recycle Bin
      if (currentCfg.isPublished && currentCfg.draftConfig?.templateId && currentCfg.draftConfig.templateId !== currentCfg.templateId) {
        const codeKey = effectiveGymCode || gymId;
        const archivedCount = countArchivedWebsitesForCode(codeKey);
        if (1 + archivedCount >= MAX_SITES_PER_GYM_CODE) {
          throw new AppError(
            409,
            'MAX_SITES_REACHED',
            'Maximum 3 websites per 6-digit code (1 live + 2 in Super Admin Recycle Bin). Ask Super Admin to permanently delete an archived website first.'
          );
        }
        archiveWebsiteSnapshot({
          gymId,
          gymCode: codeKey,
          templateId: currentCfg.templateId,
          snapshotJson: {
            templateId: currentCfg.templateId,
            hero: currentCfg.hero,
            theme: currentCfg.theme,
            publishedAt: currentCfg.publishedAt,
          },
        });
        setWebsiteEditUnlocked(gymId, false, gym.name);
      }
    }

    const published = publishWebsiteConfig(gymId, gym.name, effectiveGymCode);

    logActivity({
      gymId,
      actorId: req.user!.sub,
      actorName: req.user!.email,
      actorRole: req.user!.role,
      action: 'WEBSITE_PUBLISHED',
      module: 'websiteBuilder',
      entityType: 'GymWebsiteConfig',
      entityId: gymId,
      entityName: gym?.name ?? gymId,
      before: null,
      after: { templateId: published.templateId, publishedAt: published.publishedAt },
      reason: null,
      ip: req.ip ?? '127.0.0.1',
      device: String(req.headers['user-agent'] ?? 'Web').slice(0, 60),
      isSuspicious: false,
    });

    res.json({
      success: true,
      data: { config: published, publicUrl: `/site/${gym?.slug ?? ''}` },
    });
  })
);

// POST /api/website/revert
router.post(
  '/revert',
  requireModulePermission('settings', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId!;
    ensureWebsiteEditable(gymId);
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { name: true } });
    const reverted = revertWebsiteDraft(gymId, gym?.name);
    res.json({ success: true, data: { config: reverted } });
  })
);

// POST /api/website/verify-domain
router.post(
  '/verify-domain',
  requireModulePermission('settings', 'edit', ['SUPER_ADMIN', 'GYM_OWNER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId!;
    ensureWebsiteEditable(gymId);
    const { domain } = z.object({ domain: z.string().min(3).max(120) }).parse(req.body);
    const cleanDomain = domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    try {
      saveWebsiteDraft(gymId, { customDomain: cleanDomain });

      let dnsVerified = false;
      const platformCnamePatterns = ['vercel-dns', 'mygymflow.in', 'cname.'];
      try {
        const cnameRecords = await dns.resolveCname(cleanDomain);
        if (
          cnameRecords.some((r) => {
            const norm = (r ?? '').trim().toLowerCase().replace(/\.$/, '');
            return norm.length > 0 && platformCnamePatterns.some((p) => norm.includes(p));
          })
        ) {
          dnsVerified = true;
        }
      } catch {
        // CNAME not present; check TXT next
      }

      if (!dnsVerified) {
        try {
          const txtRecords = await dns.resolveTxt(cleanDomain);
          const expectedToken = `gymos-verify=${gymId}`;
          if (txtRecords.some((chunks) => chunks.join('').includes(expectedToken))) {
            dnsVerified = true;
          }
        } catch {
          // TXT not present
        }
      }

      if (!dnsVerified) {
        throw new AppError(
          400,
          'DNS_VERIFICATION_PENDING',
          `DNS verification pending for ${cleanDomain}. Add a CNAME record or a TXT record containing "gymos-verify=${gymId}" and retry.`
        );
      }

      const verified = markCustomDomainVerified(gymId, true);
      res.json({ success: true, data: { config: verified, verified: true } });
    } catch (err) {
      if (err instanceof Error && err.message === 'DOMAIN_TAKEN') {
        throw new AppError(409, 'DOMAIN_TAKEN', 'This custom domain is already connected to another gym');
      }
      throw err;
    }
  })
);

// Machines CRUD
router.get(
  '/machines',
  requireModulePermission('settings', 'view', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId!;
    ensureWebsiteEnabled(gymId);
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { gymCode: true } });
    res.json({ success: true, data: { machines: listMachines(gymId, false, gym?.gymCode) } });
  })
);

router.post(
  '/machines',
  requireModulePermission('settings', 'add', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId!;
    ensureWebsiteEditable(gymId);
    ensureTemplateEditable(gymId, typeof req.body?.templateId === 'string' ? req.body.templateId : undefined);
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { name: true, gymCode: true } });
    const body = machineSchema.parse(req.body);
    if (body.image) {
      body.image = await uploadBase64ToCloudinary(body.image, `gyms/${gym?.gymCode || gymId}/machines`);
    }
    const machine = createMachine(gymId, body, gym?.gymCode);
    if (machine.image) {
      recordImageEvent({
        gymId,
        gymName: gym?.name || 'Gym',
        gymCode: gym?.gymCode ?? null,
        action: 'added',
        target: 'machine',
        label: machine.name,
        imageUrl: machine.image,
      });
    }
    res.status(201).json({ success: true, data: { machine } });
  })
);

router.post(
  '/machines/bulk-preset',
  requireModulePermission('settings', 'add', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId!;
    ensureWebsiteEditable(gymId);
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { gymCode: true } });
    const existing = new Set(listMachines(gymId, false, gym?.gymCode).map((m) => m.name.toLowerCase()));
    const created = PRESET_MACHINES.filter((p) => !existing.has(p.name.toLowerCase())).map((p) =>
      createMachine(gymId, p, gym?.gymCode)
    );
    res.status(201).json({ success: true, data: { created, machines: listMachines(gymId, false, gym?.gymCode) } });
  })
);

router.put(
  '/machines/reorder',
  requireModulePermission('settings', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId!;
    ensureWebsiteEditable(gymId);
    const { orderedIds } = z.object({ orderedIds: z.array(z.string()) }).parse(req.body);
    const machines = reorderMachines(gymId, orderedIds);
    res.json({ success: true, data: { machines } });
  })
);

router.put(
  '/machines/:id',
  requireModulePermission('settings', 'edit', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId!;
    ensureWebsiteEditable(gymId);
    ensureTemplateEditable(gymId, typeof req.body?.templateId === 'string' ? req.body.templateId : undefined);
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { name: true, gymCode: true } });
    const patch = machineSchema.partial().parse(req.body);
    if (patch.image) {
      patch.image = await uploadBase64ToCloudinary(patch.image, `gyms/${gym?.gymCode || gymId}/machines`);
    }
    const updated = updateMachine(gymId, String(req.params.id), patch);
    if (!updated) throw new AppError(404, 'MACHINE_NOT_FOUND', 'Machine not found');
    if (patch.image) {
      recordImageEvent({
        gymId,
        gymName: gym?.name || 'Gym',
        gymCode: gym?.gymCode ?? null,
        action: 'added',
        target: 'machine',
        label: updated.name,
        imageUrl: patch.image,
      });
    }
    res.json({ success: true, data: { machine: updated } });
  })
);

router.delete(
  '/machines/:id',
  requireModulePermission('settings', 'delete', ['SUPER_ADMIN', 'GYM_OWNER', 'BRANCH_MANAGER']),
  asyncHandler(async (req, res) => {
    const gymId = req.tenantGymId!;
    ensureWebsiteEditable(gymId);
    ensureTemplateEditable(gymId, typeof req.body?.templateId === 'string' ? req.body.templateId : undefined);
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { name: true, gymCode: true } });
    const existingMachine = listMachines(gymId, false, gym?.gymCode).find((m) => m.id === String(req.params.id));
    const ok = deleteMachine(gymId, String(req.params.id));
    if (!ok) throw new AppError(404, 'MACHINE_NOT_FOUND', 'Machine not found');
    if (existingMachine?.image) {
      recordImageEvent({
        gymId,
        gymName: gym?.name || 'Gym',
        gymCode: gym?.gymCode ?? null,
        action: 'deleted',
        target: 'machine',
        label: existingMachine.name,
        imageUrl: existingMachine.image,
      });
    }
    res.json({ success: true, data: { deleted: true } });
  })
);

export default router;
