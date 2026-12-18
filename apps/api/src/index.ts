import app from './app';
import { env } from './config/env';
import { startDailyBackupScheduler } from './lib/backup-service';
import { prisma } from './lib/prisma';
import { hydrateSuperadminFromDb } from './lib/superadmin-store';
import { hydrateWebsiteStoreFromDb } from './lib/website-store';
import { hydrateGymAccessFromDb } from './lib/gym-access-store';
import { hydrateDashboardStoreFromDb } from './lib/dashboard-store';
import { flushLuxuryStorePersist, hydrateLuxuryStoreFromDb } from './lib/luxury-store';

async function verifyStartupSafety(): Promise<void> {
  if (process.env.DEV_IN_MEMORY_DB === 'true') {
    startDailyBackupScheduler();
    return;
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    await prisma.gym.count();
    await Promise.all([
      hydrateSuperadminFromDb(),
      hydrateWebsiteStoreFromDb(),
      hydrateGymAccessFromDb(),
      hydrateDashboardStoreFromDb(),
      hydrateLuxuryStoreFromDb(),
    ]);
  } catch (err) {
    console.error(
      '[GYM OS Startup Safety] Database is unreachable or not migrated. Run "npm run migrate" manually and ensure PostgreSQL is running.',
      err
    );
    process.exit(1);
  }

  startDailyBackupScheduler();
}

verifyStartupSafety().then(() => {
  const server = app.listen(env.PORT, () => {
    console.info(`[GYM OS API] Running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = () => {
    console.info('[GYM OS API] Shutting down gracefully...');
    server.close(async () => {
      try {
        await flushLuxuryStorePersist();
        await prisma.$disconnect();
      } catch (err) {
        console.error('[GYM OS API] Shutdown cleanup error:', err);
      } finally {
        process.exit(0);
      }
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
});
