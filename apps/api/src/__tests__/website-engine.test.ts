import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const devDb = vi.hoisted(() => ({ instance: null as any }));
vi.mock('../lib/prisma', async () => {
  const { createDevMemoryDb: createDb } = await import('../lib/dev-memory-db');
  if (!devDb.instance) devDb.instance = createDb();
  return { prisma: devDb.instance };
});

import app from '../app';
import { prisma } from '../lib/prisma';
import { updateGymFeatureFlags } from '../lib/superadmin-store';
import { setWebsiteEditUnlocked } from '../lib/website-store';
import { signAccessToken } from '../utils/jwt';

describe('Part B Phase 1: Multi-Tenant Website Engine API', () => {
  let server: Server;
  let baseUrl = '';
  let gymAToken = '';
  let gymBToken = '';
  let gymAId = '';
  let gymASlug = '';
  let gymACode = '112233';
  let gymBId = '';

  beforeAll(async () => {
    server = app.listen(0);
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind server');
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rahul@gmail.com', password: 'rahul123' }),
    });
    const loginJson = (await loginRes.json()) as { data: { accessToken: string; user: { gymId: string } } };
    gymAToken = loginJson.data.accessToken;
    gymAId = loginJson.data.user.gymId;

    const gymA = await prisma.gym.findUnique({ where: { id: gymAId } });
    gymASlug = gymA!.slug;
    gymACode = gymA?.gymCode || '112233';

    // Create Gym B for tenant isolation tests
    const gymB = await prisma.gym.create({
      data: {
        name: 'Titan Gym B',
        slug: 'titan-gym-b',
        status: 'ACTIVE',
      },
    });
    gymBId = gymB.id;
    gymBToken = signAccessToken({
      sub: 'owner_b',
      gymId: gymBId,
      branchId: null,
      role: 'GYM_OWNER',
      email: 'ownerb@example.com',
    });
  });

  afterAll(async () => {
    if (gymBId) {
      await prisma.gym.deleteMany({ where: { id: gymBId } });
    }
    server?.close();
  });

  it('returns comingSoon when unpublished or when websiteBuilder feature flag is OFF', async () => {
    // Initially unpublished
    const unpubRes = await fetch(`${baseUrl}/api/public/gym/${gymASlug}`);
    const unpubJson = (await unpubRes.json()) as { data: { comingSoon: boolean; reason: string } };
    expect(unpubRes.status).toBe(200);
    expect(unpubJson.data.comingSoon).toBe(true);
    expect(unpubJson.data.reason).toBe('UNPUBLISHED');

    // Publish without 6-digit gymCode -> 400
    const badPubRes = await fetch(`${baseUrl}/api/website/publish`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${gymAToken}` },
    });
    expect(badPubRes.status).toBe(400);

    // Publish Gym A with 6-digit gymCode
    const pubRes = await fetch(`${baseUrl}/api/website/publish`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${gymAToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ gymCode: gymACode }),
    });
    expect(pubRes.status).toBe(200);

    // Disable websiteBuilder flag via Super Admin store -> Coming Soon + 403 on builder
    updateGymFeatureFlags(gymAId, {
      planTemplate: 'Custom',
      modules: { websiteBuilder: false },
    });

    const disabledPub = await fetch(`${baseUrl}/api/public/gym/${gymASlug}`);
    const disabledJson = (await disabledPub.json()) as { data: { comingSoon: boolean; reason: string } };
    expect(disabledJson.data.comingSoon).toBe(true);
    expect(disabledJson.data.reason).toBe('FEATURE_DISABLED');

    const builderBlocked = await fetch(`${baseUrl}/api/website/config`, {
      headers: { Authorization: `Bearer ${gymAToken}` },
    });
    expect(builderBlocked.status).toBe(403);

    // Re-enable for remaining tests & verify post-publish lock until Super Admin unlocks
    updateGymFeatureFlags(gymAId, {
      planTemplate: 'Pro',
      modules: { websiteBuilder: true },
    });

    const lockedDraft = await fetch(`${baseUrl}/api/website/draft`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${gymAToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ hero: { title: 'Should Be Locked', subtitle: '', image: '', ctaText: 'Join', ctaLink: '#enquiry' } }),
    });
    expect(lockedDraft.status).toBe(403);

    setWebsiteEditUnlocked(gymAId, true);
  });

  it('enforces tenant isolation for machines and whitelists public DTO (no private trainer/member fields)', async () => {
    const createRes = await fetch(`${baseUrl}/api/website/machines`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${gymAToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Hack Squat Pro',
        category: 'Strength',
        muscleGroup: 'Legs',
        description: 'Linear bearing sled',
      }),
    });
    expect(createRes.status).toBe(201);
    const { data: { machine } } = (await createRes.json()) as { data: { machine: { id: string } } };

    // Gym B cannot update or delete Gym A's machine
    const crossUpdate = await fetch(`${baseUrl}/api/website/machines/${machine.id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${gymBToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Hacked Name' }),
    });
    expect(crossUpdate.status).toBe(404);

    const crossDelete = await fetch(`${baseUrl}/api/website/machines/${machine.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${gymBToken}` },
    });
    expect(crossDelete.status).toBe(404);

    // Public DTO must NEVER leak trainer phone/email/salary or member lists
    const pubRes = await fetch(`${baseUrl}/api/public/gym/${gymASlug}`);
    const pubJson = (await pubRes.json()) as {
      data: {
        comingSoon: boolean;
        trainers: Array<Record<string, unknown>>;
        machines: Array<{ id: string; name: string }>;
      };
    };
    expect(pubJson.data.comingSoon).toBe(false);
    expect(pubJson.data.machines.some((m) => m.id === machine.id)).toBe(true);
    for (const t of pubJson.data.trainers) {
      expect(t).not.toHaveProperty('phone');
      expect(t).not.toHaveProperty('email');
      expect(t).not.toHaveProperty('salaryAmount');
    }
    expect(pubJson.data).not.toHaveProperty('members');
    expect(pubJson.data).not.toHaveProperty('payments');
  });

  it('validates public enquiry, ignores honeypot spam, creates WEBSITE enquiry, and enforces 5/hour rate limit', async () => {
    // Honeypot triggered -> accepted silently without creating enquiry
    const spamRes = await fetch(`${baseUrl}/api/public/gym/${gymASlug}/enquiry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bot Spammer',
        phone: '9876500001',
        website: 'https://spam.example.com',
      }),
    });
    expect(spamRes.status).toBe(201);

    // Real enquiries (limit 5/hr per IP; spamRes above already counted as 1 request against IP limiter, so 4 more succeed then 6th gets 429)
    for (let i = 0; i < 4; i++) {
      const okRes = await fetch(`${baseUrl}/api/public/gym/${gymASlug}/enquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Website Lead ${i}`,
          phone: `987651110${i}`,
          message: '<b>Interested</b> in monthly plan',
        }),
      });
      expect(okRes.status).toBe(201);
    }

    // 6th request within the hour -> 429 RATE_LIMITED
    const limitedRes = await fetch(`${baseUrl}/api/public/gym/${gymASlug}/enquiry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Rate Limited Lead',
        phone: '9876511199',
      }),
    });
    expect(limitedRes.status).toBe(429);

    // Verify WEBSITE enquiry exists in Gym A's enquiries
    const enqListRes = await fetch(`${baseUrl}/api/dashboard/enquiries`, {
      headers: { Authorization: `Bearer ${gymAToken}` },
    });
    const enqListJson = (await enqListRes.json()) as {
      data: { enquiries: Array<{ fullName: string; source: string; notes?: string }> };
    };
    const lead = enqListJson.data.enquiries.find((e) => e.fullName === 'Website Lead 0');
    expect(lead).toBeDefined();
    expect(lead?.source).toBe('WEBSITE');
    expect(lead?.notes).not.toContain('<b>'); // HTML sanitized
  });

  it('supports builder draft save, publish, and revert without leaking unpublished drafts', async () => {
    // 1. Save draft hero title
    const draftRes = await fetch(`${baseUrl}/api/website/draft`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${gymAToken}`,
      },
      body: JSON.stringify({
        templateId: 'luxury-gold',
        hero: {
          title: 'Draft Title v1',
          subtitle: 'Draft subtitle',
          image: '',
          ctaText: 'Join Now',
          ctaLink: '#enquiry',
        },
      }),
    });
    expect(draftRes.status).toBe(200);

    // Public site should NOT yet show Draft Title v1
    const pubBefore = await fetch(`${baseUrl}/api/public/gym/${gymASlug}`);
    const pubBeforeJson = (await pubBefore.json()) as {
      data: { websiteConfig: { hero: { title: string } } };
    };
    expect(pubBeforeJson.data.websiteConfig.hero.title).not.toBe('Draft Title v1');

    // 2. Publish -> Public site now shows Draft Title v1
    const publishRes = await fetch(`${baseUrl}/api/website/publish`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${gymAToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ gymCode: gymACode }),
    });
    expect(publishRes.status).toBe(200);

    const pubAfter = await fetch(`${baseUrl}/api/public/gym/${gymASlug}`);
    const pubAfterJson = (await pubAfter.json()) as {
      data: { websiteConfig: { templateId: string; hero: { title: string } } };
    };
    expect(pubAfterJson.data.websiteConfig.templateId).toBe('luxury-gold');
    expect(pubAfterJson.data.websiteConfig.hero.title).toBe('Draft Title v1');

    // 3. Edit draft again then revert -> draft returns to Draft Title v1
    const draft2Res = await fetch(`${baseUrl}/api/website/draft`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${gymAToken}`,
      },
      body: JSON.stringify({
        hero: {
          title: 'Temporary Unwanted Draft',
          subtitle: 'Temp',
          image: '',
          ctaText: 'Join',
          ctaLink: '#enquiry',
        },
      }),
    });
    expect(draft2Res.status).toBe(200);

    const revertRes = await fetch(`${baseUrl}/api/website/revert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${gymAToken}` },
    });
    expect(revertRes.status).toBe(200);
    const revertJson = (await revertRes.json()) as {
      data: { config: { draftConfig: { hero: { title: string } } } };
    };
    expect(revertJson.data.config.draftConfig.hero.title).toBe('Draft Title v1');
  });
});
