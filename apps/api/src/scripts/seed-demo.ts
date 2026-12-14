import 'dotenv/config';
import { prisma } from '../lib/prisma';

async function main() {
  console.warn(
    '⚠️  WARNING: npm run seed:demo is ONLY for empty demo databases. It will refuse to run if any table already has rows.'
  );

  const [gyms, users, members, plans] = await Promise.all([
    prisma.gym.count(),
    prisma.user.count(),
    prisma.member.count(),
    prisma.membershipPlan.count(),
  ]);

  if (gyms > 0 || users > 0 || members > 0 || plans > 0) {
    console.error(
      `[GYM OS Seed] Refusing to seed: database is NOT empty (gyms=${gyms}, users=${users}, members=${members}, plans=${plans}).`
    );
    await prisma.$disconnect();
    process.exit(1);
  }

  console.log('[GYM OS Seed] Database is empty. Ready for manual demo seeding via prisma/seed.ts.');
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('[GYM OS Seed] Error:', err);
  await prisma.$disconnect();
  process.exit(1);
});
