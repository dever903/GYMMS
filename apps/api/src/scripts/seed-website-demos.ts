import 'dotenv/config';
import { prisma } from '../lib/prisma';
import { createMachine, listMachines, publishWebsiteConfig, saveWebsiteDraft } from '../lib/website-store';

async function main() {
  const gyms = await prisma.gym.findMany({ take: 2, orderBy: { createdAt: 'asc' } });
  if (gyms.length === 0) {
    console.log('[Seed Websites] No gyms found.');
    return;
  }

  const demoTemplates = ['dark-athletic', 'luxury-gold'];
  for (let i = 0; i < gyms.length; i++) {
    const gym = gyms[i];
    const templateId = demoTemplates[i % demoTemplates.length];
    saveWebsiteDraft(
      gym.id,
      {
        templateId,
        hero: {
          title: i === 0 ? `Train Stronger at ${gym.name}` : `${gym.name} — Private Strength Club`,
          subtitle: 'Calibrated strength equipment, attentive coaching, and flexible memberships.',
          image: '',
          ctaText: i === 0 ? 'Book a Free Trial' : 'Request Private Tour',
          ctaLink: '#enquiry',
        },
        contact: {
          phone: gym.phone || '9876543210',
          email: gym.email || 'hello@gymos.in',
          address: gym.address || 'Main Market Road, Sector 14',
          mapEmbedUrl: '',
        },
      },
      gym.name
    );

    if (listMachines(gym.id).length === 0) {
      createMachine(gym.id, {
        name: 'Competition Power Rack',
        category: 'Free Weights',
        muscleGroup: 'Full Body',
        description: '3x3 11-gauge steel rack with calibrated plates.',
      });
      createMachine(gym.id, {
        name: '45° Linear Leg Press',
        category: 'Strength',
        muscleGroup: 'Legs',
        description: 'Smooth linear bearing sled for lower-body hypertrophy.',
      });
    }

    publishWebsiteConfig(gym.id, gym.name);
    console.log(`[Seed Websites] Published /site/${gym.slug} using template "${templateId}"`);
  }
}

main().catch((err) => {
  console.error('[Seed Websites] Error:', err);
  process.exit(1);
});
